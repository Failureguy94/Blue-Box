import {
  Injectable,
  Logger,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../websocket/notifications.service.js';
import {
  daysBetween,
  timezoneOffsetMinutes,
} from '../common/utils/date.util.js';
import {
  dailyOverlapMinutes,
  windowLength,
} from '../common/utils/schedule.util.js';

type PrismaDelegate = any;

/** Queue entries expire after 7 days of waiting. */
const QUEUE_TTL_DAYS = 7;
/** Days of consistent check-ins before identity reveal unlocks. */
const REVEAL_ELIGIBLE_DAYS = 30;
/** Minimum compatibility score (0–100) required to form a pact. */
const MIN_MATCH_SCORE = 40;
/** Partners' clocks may differ by at most this much. */
export const MAX_TIMEZONE_GAP_MINUTES = 3 * 60;
/**
 * Partners must share at least this much study time a day, or the whole of
 * the shorter window when it is shorter than this.
 */
export const MIN_SHARED_STUDY_MINUTES = 60;
/** Partners' (verified) ages may differ by at most this many years. */
export const MAX_AGE_GAP_YEARS = 4;
/** Bonus points when both exam dates fall within EXAM_DATE_WINDOW_DAYS. */
export const EXAM_DATE_BONUS = 10;
export const EXAM_DATE_WINDOW_DAYS = 30;

/** Thrown inside the pact transaction to roll it back when a race is lost. */
class MatchClaimLostError extends Error {}

interface PairFit {
  score: number;
  /** False when a hard rule (age gap, timezone gap, shared study time) fails. */
  eligible: boolean;
}

interface Candidate {
  entryId: string;
  userId: string;
  profile: any;
  reliabilityScore: number;
}

/**
 * Matching model (MVP hypothesis — see PRD §6):
 *   Hard filter : both identity-verified, opposite gender, no active pact,
 *                 never a past partner or anyone either side reported,
 *                 at most 4 years apart in age, at most 3h apart in
 *                 timezone, at least 1h of shared study time a day
 *   Scored      : timezone proximity   (30%)
 *                 schedule overlap     (30%)
 *                 goal similarity      (20%)
 *                 reliability closeness(20%)
 */
@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  // ─── Queue ──────────────────────────────────────────────

  async joinQueue(userId: string) {
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
    });
    if (!profile) {
      throw new BadRequestException('Complete onboarding before matching');
    }

    if (!(await this.isVerified(userId))) {
      throw new ForbiddenException('Verify your identity before matching');
    }

    const activePact = await this.findActivePact(userId);
    if (activePact) {
      throw new ConflictException('You already have an active pact');
    }

    // An expired entry is invisible to other users, so it must not be reused.
    await this.expireStaleEntries(userId);

    const existingEntry = await this.db.matchQueueEntry.findFirst({
      where: { userId, status: 'WAITING' },
    });
    if (existingEntry) {
      // Idempotent — try matching again instead of erroring
      const pact = await this.tryMatch(userId, existingEntry.id);
      return pact
        ? { status: 'MATCHED', pact }
        : { status: 'WAITING', entry: existingEntry };
    }

    const entry = await this.db.matchQueueEntry.create({
      data: {
        userId,
        expiresAt: new Date(Date.now() + QUEUE_TTL_DAYS * 86_400_000),
      },
    });

    const pact = await this.tryMatch(userId, entry.id);
    return pact ? { status: 'MATCHED', pact } : { status: 'WAITING', entry };
  }

  async leaveQueue(userId: string) {
    await this.db.matchQueueEntry.updateMany({
      where: { userId, status: 'WAITING' },
      data: { status: 'CANCELLED' },
    });
    return { message: 'Left the matching queue' };
  }

  async getQueueStatus(userId: string) {
    const activePact = await this.findActivePact(userId);
    if (activePact) {
      return { status: 'MATCHED', pactId: activePact.id };
    }

    await this.expireStaleEntries(userId);
    const entry = await this.db.matchQueueEntry.findFirst({
      where: { userId, status: 'WAITING' },
    });

    if (!entry) return { status: 'IDLE' };

    // Poll-driven matching: each status check attempts a match
    const pact = await this.tryMatch(userId, entry.id);
    if (pact) return { status: 'MATCHED', pactId: pact.id };

    return { status: 'WAITING', since: entry.createdAt };
  }

  // ─── Matcher ────────────────────────────────────────────

  /**
   * Attempts to find the best compatible waiting partner.
   * Returns the created pact, or null when no one clears MIN_MATCH_SCORE.
   */
  private async tryMatch(userId: string, entryId: string) {
    // Entries created before verification existed stay WAITING; neither side
    // of a pact may be unverified.
    if (!(await this.isVerified(userId))) return null;

    const me = await this.loadCandidate(userId, entryId);
    if (!me) return null;

    const excluded = await this.excludedPartnerIds(userId);

    const waiting = await this.db.matchQueueEntry.findMany({
      where: {
        status: 'WAITING',
        userId: { notIn: [userId, ...excluded] },
        expiresAt: { gt: new Date() },
        user: { identityVerification: { status: 'APPROVED' } },
      },
      orderBy: { createdAt: 'asc' },
    });

    let best: { candidate: Candidate; score: number } | null = null;

    for (const entry of waiting) {
      const candidate = await this.loadCandidate(entry.userId, entry.id);
      if (!candidate) continue;

      // Hard filter: opposite gender (MVP hypothesis)
      if (candidate.profile.gender === me.profile.gender) continue;

      // Hard filter: candidate must not already be in a pact
      if (await this.findActivePact(candidate.userId)) continue;

      const { score, eligible } = this.assessPair(me, candidate);
      if (!eligible) continue;
      if (score >= MIN_MATCH_SCORE && (!best || score > best.score)) {
        best = { candidate, score };
      }
    }

    if (!best) return null;

    return this.createPact(me, best.candidate, best.score);
  }

  private assessPair(a: Candidate, b: Candidate): PairFit {
    const offsetA = timezoneOffsetMinutes(a.profile.timezone);
    const offsetB = timezoneOffsetMinutes(b.profile.timezone);

    const timezoneGap = Math.abs(offsetA - offsetB);

    // Timezone proximity: 0 offset → 1.0, 12h apart → 0.0
    const timezoneScore = Math.max(0, 1 - timezoneGap / 720);

    // Real-time schedule overlap (each window converted from its owner's
    // local time), relative to the shorter window
    const overlap = dailyOverlapMinutes(
      {
        startMinutes: a.profile.scheduleStartMinutes,
        endMinutes: a.profile.scheduleEndMinutes,
        utcOffsetMinutes: offsetA,
      },
      {
        startMinutes: b.profile.scheduleStartMinutes,
        endMinutes: b.profile.scheduleEndMinutes,
        utcOffsetMinutes: offsetB,
      },
    );
    const shorterWindow = Math.min(
      windowLength(
        a.profile.scheduleStartMinutes,
        a.profile.scheduleEndMinutes,
      ),
      windowLength(
        b.profile.scheduleStartMinutes,
        b.profile.scheduleEndMinutes,
      ),
    );
    const scheduleScore = overlap / shorterWindow;

    // Goal similarity: token overlap of the goal strings
    const goalScore = this.goalSimilarity(
      a.profile.studyGoal,
      b.profile.studyGoal,
    );

    // Reliability closeness: 0 gap → 1.0, 100 gap → 0.0
    const reliabilityScore =
      1 - Math.abs(a.reliabilityScore - b.reliabilityScore) / 100;

    // Same exam season: both partners face the same deadline pressure.
    const examBonus = this.sameExamSeason(
      a.profile.examDate,
      b.profile.examDate,
    )
      ? EXAM_DATE_BONUS
      : 0;

    const score = Math.min(
      100,
      timezoneScore * 30 +
        scheduleScore * 30 +
        goalScore * 20 +
        reliabilityScore * 20 +
        examBonus,
    );

    const eligible =
      Math.abs(a.profile.age - b.profile.age) <= MAX_AGE_GAP_YEARS &&
      timezoneGap <= MAX_TIMEZONE_GAP_MINUTES &&
      overlap >= Math.min(MIN_SHARED_STUDY_MINUTES, shorterWindow);

    return { score: Math.round(score * 10) / 10, eligible };
  }

  private sameExamSeason(a?: string | null, b?: string | null): boolean {
    if (!a || !b) return false;
    return Math.abs(daysBetween(a, b)) <= EXAM_DATE_WINDOW_DAYS;
  }

  private goalSimilarity(goalA: string, goalB: string): number {
    const tokenize = (s: string) =>
      new Set(
        s
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length > 1),
      );
    const setA = tokenize(goalA);
    const setB = tokenize(goalB);
    if (setA.size === 0 || setB.size === 0) return 0;

    let common = 0;
    for (const token of setA) if (setB.has(token)) common++;
    const union = setA.size + setB.size - common;
    return union === 0 ? 0 : common / union; // Jaccard
  }

  // ─── Pact Creation ──────────────────────────────────────

  private async createPact(a: Candidate, b: Candidate, score: number) {
    const revealEligibleAt = new Date(
      Date.now() + REVEAL_ELIGIBLE_DAYS * 86_400_000,
    );

    // Two users polling at the same moment can both pick the same waiting
    // candidate. Claiming both queue entries with a WAITING precondition makes
    // the second transaction see count < 2 (Postgres re-checks the WHERE after
    // the first commit) and roll back instead of creating a second pact.
    let pact: { id: string };
    try {
      pact = await this.db.$transaction(async (tx: PrismaDelegate) => {
        const claimed = await tx.matchQueueEntry.updateMany({
          where: { id: { in: [a.entryId, b.entryId] }, status: 'WAITING' },
          data: { status: 'MATCHED' },
        });
        if (claimed.count !== 2) {
          throw new MatchClaimLostError();
        }

        const created = await tx.pact.create({
          data: {
            userAId: a.userId,
            userBId: b.userId,
            revealEligibleAt,
          },
        });

        await tx.pactEvent.create({
          data: {
            pactId: created.id,
            type: 'PACT_CREATED',
            metadata: { matchScore: score },
          },
        });

        return created;
      });
    } catch (error) {
      if (error instanceof MatchClaimLostError) return null;
      throw error;
    }

    this.logger.log(
      `Pact ${pact.id} created (score ${score}) between ${a.userId} and ${b.userId}`,
    );

    this.notifications.notifyUser(a.userId, 'pact:created', {
      pactId: pact.id,
    });
    this.notifications.notifyUser(b.userId, 'pact:created', {
      pactId: pact.id,
    });

    return pact;
  }

  // ─── Helpers ────────────────────────────────────────────

  private async loadCandidate(
    userId: string,
    entryId: string,
  ): Promise<Candidate | null> {
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
    });
    if (!profile) return null;

    const stats = await this.db.accountabilityStats.findUnique({
      where: { userId },
    });

    return {
      entryId,
      userId,
      profile,
      reliabilityScore: stats?.reliabilityScore ?? 100,
    };
  }

  /**
   * Users this user must never be paired with: anyone they have shared a
   * pact with (however it ended), and anyone who reported them or whom they
   * reported, whatever the outcome of the report.
   */
  private async excludedPartnerIds(userId: string): Promise<string[]> {
    const [pacts, reports, blocks] = await Promise.all([
      this.db.pact.findMany({
        where: { OR: [{ userAId: userId }, { userBId: userId }] },
        select: { userAId: true, userBId: true },
      }),
      this.db.report.findMany({
        where: {
          OR: [{ reporterUserId: userId }, { reportedUserId: userId }],
        },
        select: { reporterUserId: true, reportedUserId: true },
      }),
      this.db.block.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      }),
    ]);

    const ids = new Set<string>();
    for (const p of pacts) {
      ids.add(p.userAId === userId ? p.userBId : p.userAId);
    }
    for (const r of reports) {
      ids.add(
        r.reporterUserId === userId ? r.reportedUserId : r.reporterUserId,
      );
    }
    for (const b of blocks) {
      ids.add(b.blockerId === userId ? b.blockedId : b.blockerId);
    }
    return [...ids];
  }

  /** Marks the user's waiting entries past their expiry as EXPIRED. */
  private expireStaleEntries(userId: string) {
    return this.db.matchQueueEntry.updateMany({
      where: { userId, status: 'WAITING', expiresAt: { lte: new Date() } },
      data: { status: 'EXPIRED' },
    });
  }

  private async isVerified(userId: string): Promise<boolean> {
    const row = await this.db.identityVerification.findUnique({
      where: { userId },
      select: { status: true },
    });
    return row?.status === 'APPROVED';
  }

  private findActivePact(userId: string) {
    return this.db.pact.findFirst({
      where: {
        status: { in: ['ACTIVE', 'AT_RISK', 'REVEALED'] },
        OR: [{ userAId: userId }, { userBId: userId }],
      },
    });
  }
}
