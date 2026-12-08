import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PactsService } from './pacts.service.js';
import { EndPactReasonDto } from './dto/pact.dto.js';
import {
  daysBetween,
  localDateString,
  shiftDateString,
} from '../common/utils/date.util.js';

type PrismaDelegate = any;

const LIVE_STATUSES = ['ACTIVE', 'AT_RISK', 'REVEALED'];
const DAYS_PER_WEEK = 7;
/** Days into the next week during which the review card stays open. */
export const REVIEW_OPEN_DAYS = 3;

export interface PactWeek {
  /** 1-based index of the most recently completed week. */
  weekIndex: number;
  /** First and last day of that week (YYYY-MM-DD, inclusive). */
  from: string;
  to: string;
  /** Days elapsed in the current (incomplete) week: 0 on its first day. */
  daysIntoNextWeek: number;
}

/**
 * The most recently completed pact week, for a pact that started on
 * `startDate`, as seen on `today` (both local dates). Null during week 1.
 */
export function lastCompletedWeek(
  startDate: string,
  today: string,
): PactWeek | null {
  const days = daysBetween(startDate, today);
  const weekIndex = Math.floor(days / DAYS_PER_WEEK);
  if (weekIndex < 1) return null;
  const from = shiftDateString(startDate, (weekIndex - 1) * DAYS_PER_WEEK);
  return {
    weekIndex,
    from,
    to: shiftDateString(from, DAYS_PER_WEEK - 1),
    daysIntoNextWeek: days % DAYS_PER_WEEK,
  };
}

export interface WeekTally {
  completed: number;
  missed: number;
  rested: number;
  studyMinutes: number;
}

/**
 * Count a week of check-in rows. A past day with no row counts as missed,
 * the same as the close-out job would mark it.
 */
export function tallyWeek(
  rows: { status: string; studyMinutes: number }[],
): WeekTally {
  const completed = rows.filter((r) => r.status === 'COMPLETED').length;
  const rested = rows.filter((r) => r.status === 'REST').length;
  return {
    completed,
    rested,
    missed: DAYS_PER_WEEK - completed - rested,
    studyMinutes: rows.reduce((sum, r) => sum + (r.studyMinutes ?? 0), 0),
  };
}

export interface WeeklyReviewView extends PactWeek {
  pactId: string;
  me: WeekTally;
  partner: WeekTally;
  decision: 'CONTINUE' | 'END' | null;
  /** Show the review card: undecided and within REVIEW_OPEN_DAYS. */
  open: boolean;
}

/**
 * The weekly review: after each 7-day pact week both partners see how the
 * week went and may continue or end. It's never a gate: no decision means
 * the pact simply continues.
 */
@Injectable()
export class WeeklyReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pacts: PactsService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  /** Review of the last completed week of a pact, from `userId`'s side. */
  async getReview(
    userId: string,
    pactId: string,
    now: Date = new Date(),
  ): Promise<WeeklyReviewView | null> {
    const pact = await this.getLivePact(userId, pactId);
    return this.buildReview(pact, userId, now);
  }

  /** Same as getReview, for a pact already loaded (used by the weekly job). */
  async buildReview(
    pact: { id: string; userAId: string; userBId: string; startedAt: Date },
    userId: string,
    now: Date = new Date(),
  ): Promise<WeeklyReviewView | null> {
    const timezone = await this.timezoneOf(userId);
    const week = lastCompletedWeek(
      localDateString(timezone, pact.startedAt),
      localDateString(timezone, now),
    );
    if (!week) return null;

    const partnerId = pact.userAId === userId ? pact.userBId : pact.userAId;
    const rows: { userId: string; status: string; studyMinutes: number }[] =
      await this.db.dailyCheckIn.findMany({
        where: {
          userId: { in: [userId, partnerId] },
          date: { gte: week.from, lte: week.to },
        },
        select: { userId: true, status: true, studyMinutes: true },
      });
    const review = await this.db.weeklyReview.findUnique({
      where: {
        pactId_weekIndex_userId: {
          pactId: pact.id,
          weekIndex: week.weekIndex,
          userId,
        },
      },
    });

    return {
      pactId: pact.id,
      ...week,
      me: tallyWeek(rows.filter((r) => r.userId === userId)),
      partner: tallyWeek(rows.filter((r) => r.userId === partnerId)),
      decision: review?.decision ?? null,
      open: !review && week.daysIntoNextWeek < REVIEW_OPEN_DAYS,
    };
  }

  /** Record a decision for the last completed week. END ends the pact. */
  async decide(
    userId: string,
    pactId: string,
    weekIndex: number,
    decision: 'CONTINUE' | 'END',
    reason?: EndPactReasonDto,
  ) {
    const pact = await this.getLivePact(userId, pactId);
    const current = await this.buildReview(pact, userId);
    if (!current || current.weekIndex !== weekIndex) {
      throw new BadRequestException('That week is not open for review');
    }

    try {
      await this.db.weeklyReview.create({
        data: { pactId, weekIndex, userId, decision },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException('You already reviewed this week');
      }
      throw err;
    }

    if (decision === 'END') {
      await this.pacts.endPact(
        userId,
        pactId,
        reason ?? EndPactReasonDto.NOT_A_FIT,
      );
    }
    return { weekIndex, decision, ended: decision === 'END' };
  }

  private async getLivePact(userId: string, pactId: string) {
    const pact = await this.db.pact.findUnique({ where: { id: pactId } });
    if (!pact) throw new NotFoundException('Pact not found');
    if (pact.userAId !== userId && pact.userBId !== userId) {
      throw new ForbiddenException('Not a member of this pact');
    }
    if (!LIVE_STATUSES.includes(pact.status)) {
      throw new BadRequestException('Pact is not active');
    }
    return pact;
  }

  private async timezoneOf(userId: string): Promise<string> {
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
      select: { timezone: true },
    });
    return profile?.timezone ?? 'UTC';
  }
}
