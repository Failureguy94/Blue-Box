import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { NotificationsService } from '../websocket/notifications.service.js';
import { MailService } from '../mail/mail.service.js';
import {
  claimNotification,
  hasNotification,
} from '../notifications/notification-log.js';
import {
  SendReactionDto,
  RevealConsentDto,
  EndPactReasonDto,
} from './dto/pact.dto.js';
import { localDateString } from '../common/utils/date.util.js';
import { clampLimit } from '../common/utils/pagination.util.js';

type PrismaDelegate = any;

const LIVE_STATUSES = ['ACTIVE', 'AT_RISK', 'REVEALED'];
/** A partner can only be nudged on a day they still owe a check-in. */
const NUDGEABLE_TODAY = ['PENDING'];

@Injectable()
export class PactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  // ─── Active Pact View ───────────────────────────────────

  async getActivePact(userId: string) {
    const pact = await this.findLivePact(userId);
    if (!pact) return null;

    const partnerId = this.partnerOf(pact, userId);
    const partner = await this.usersService.getPartnerView(partnerId);

    // Partner's accountability status for today (their local date)
    const partnerProfile = await this.db.anonymousProfile.findUnique({
      where: { userId: partnerId },
      select: { timezone: true },
    });
    const partnerToday = localDateString(partnerProfile?.timezone ?? 'UTC');
    const partnerCheckIn = await this.db.dailyCheckIn.findUnique({
      where: { userId_date: { userId: partnerId, date: partnerToday } },
    });
    // Partner-safe plan fields only (never ids of other rows, never notes).
    const partnerPlan = await this.db.dailyPlanTask.findMany({
      where: { userId: partnerId, date: partnerToday },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        subject: true,
        kind: true,
        quantity: true,
        done: true,
      },
    });
    const partnerActiveSession = await this.db.studySession.findFirst({
      where: { userId: partnerId, status: 'ACTIVE' },
      select: { startedAt: true, plannedMinutes: true },
    });

    // Time both partners were in a focus session together, last 7 days.
    // Each completed session stores its overlap; take the larger side so a
    // partner who never completes sessions doesn't hide the shared time.
    const since = new Date(Date.now() - 7 * 24 * 60 * 60_000);
    const together: {
      userId: string;
      _sum: { overlapMinutes: number | null };
    }[] = await this.db.studySession.groupBy({
      by: ['userId'],
      where: {
        pactId: pact.id,
        status: 'COMPLETED',
        endedAt: { gte: since },
      },
      _sum: { overlapMinutes: true },
    });
    const togetherMinutesThisWeek = Math.max(
      0,
      ...together.map((t) => t._sum.overlapMinutes ?? 0),
    );
    const myActiveSession = !!(await this.db.studySession.findFirst({
      where: { userId, status: 'ACTIVE' },
      select: { id: true },
    }));

    const revealed = pact.status === 'REVEALED';
    const revealedIdentity = revealed
      ? await this.db.user.findUnique({
          where: { id: partnerId },
          select: { displayName: true, avatarUrl: true },
        })
      : null;

    const myConsent = await this.db.revealConsent.findUnique({
      where: { pactId_userId: { pactId: pact.id, userId } },
    });

    const partnerTodayStatus = partnerCheckIn?.status ?? 'PENDING';
    const nudgedToday = await hasNotification(
      this.db,
      userId,
      'NUDGE_SENT',
      await this.localToday(userId),
    );

    return {
      id: pact.id,
      status: pact.status,
      startedAt: pact.startedAt,
      revealEligibleAt: pact.revealEligibleAt,
      revealEligible:
        !!pact.revealEligibleAt &&
        new Date(pact.revealEligibleAt) <= new Date(),
      // Only the user's OWN consent is ever exposed (PRD: a decline must
      // not reveal the partner's choice).
      myRevealConsent: myConsent?.consent ?? null,
      togetherMinutesThisWeek,
      myActiveSession,
      nudgedToday,
      canNudge: !nudgedToday && NUDGEABLE_TODAY.includes(partnerTodayStatus),
      partner: {
        ...partner,
        todayStatus: partnerTodayStatus,
        todayStudyMinutes: partnerCheckIn?.studyMinutes ?? 0,
        activeSession: partnerActiveSession,
        todayPlan: partnerPlan,
        ...(revealedIdentity ?? {}),
      },
    };
  }

  // ─── History & Events ───────────────────────────────────

  async getPactHistory(userId: string) {
    const pacts = await this.db.pact.findMany({
      where: {
        status: 'ENDED',
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      orderBy: { endedAt: 'desc' },
    });

    // Who ended each pact: the PACT_ENDED actor (the leaver, or the silent
    // user for a ghosted pact).
    const endEvents: { pactId: string; actorUserId: string | null }[] =
      pacts.length === 0
        ? []
        : await this.db.pactEvent.findMany({
            where: {
              pactId: { in: pacts.map((p: any) => p.id) },
              type: 'PACT_ENDED',
            },
            select: { pactId: true, actorUserId: true },
          });
    const endedBy = new Map(endEvents.map((e) => [e.pactId, e.actorUserId]));
    const blocks: { blockedId: string }[] = await this.db.block.findMany({
      where: { blockerId: userId },
      select: { blockedId: true },
    });
    const blocked = new Set(blocks.map((b) => b.blockedId));

    return Promise.all(
      pacts.map(async (pact: any) => {
        const partnerId = this.partnerOf(pact, userId);
        const partnerProfile = await this.db.anonymousProfile.findUnique({
          where: { userId: partnerId },
          select: { anonymousCode: true, studyGoal: true },
        });
        return {
          id: pact.id,
          startedAt: pact.startedAt,
          endedAt: pact.endedAt,
          endReason: pact.endReason,
          endedByMe: endedBy.get(pact.id) === userId,
          blockedByMe: blocked.has(partnerId),
          partnerAnonymousCode: partnerProfile?.anonymousCode ?? 'Unknown',
          partnerStudyGoal: partnerProfile?.studyGoal ?? '',
        };
      }),
    );
  }

  async getPactEvents(userId: string, pactId: string, limit?: number) {
    const pact = await this.getOwnedPact(userId, pactId);

    return this.db.pactEvent.findMany({
      where: { pactId: pact.id },
      orderBy: { createdAt: 'desc' },
      take: clampLimit(limit, 50, 200),
      select: {
        id: true,
        type: true,
        metadata: true,
        createdAt: true,
        actorUserId: true,
      },
    });
  }

  // ─── Reactions ──────────────────────────────────────────

  async sendReaction(userId: string, pactId: string, dto: SendReactionDto) {
    const pact = await this.getOwnedPact(userId, pactId);

    if (!LIVE_STATUSES.includes(pact.status)) {
      throw new BadRequestException('Pact is not active');
    }

    const partnerId = this.partnerOf(pact, userId);

    const reaction = await this.db.reaction.create({
      data: {
        pactId: pact.id,
        senderUserId: userId,
        receiverUserId: partnerId,
        type: dto.type,
      },
    });

    await this.db.pactEvent.create({
      data: {
        pactId: pact.id,
        actorUserId: userId,
        type: 'REACTION_SENT',
        metadata: { reactionType: dto.type },
      },
    });

    this.notifications.notifyUser(partnerId, 'partner:reaction', {
      type: dto.type,
    });

    return reaction;
  }

  async getReactions(userId: string, pactId: string, limit?: number) {
    const pact = await this.getOwnedPact(userId, pactId);

    return this.db.reaction.findMany({
      where: { pactId: pact.id },
      orderBy: { createdAt: 'desc' },
      take: clampLimit(limit, 50, 200),
      select: {
        id: true,
        type: true,
        createdAt: true,
        senderUserId: true,
      },
    });
  }

  // ─── Nudge ──────────────────────────────────────────────

  /**
   * One nudge per sender per local day, only while the partner still owes
   * today's check-in. Emails the partner unless they turned reminders off.
   */
  /**
   * Block a current or past pact partner: they are never matched with you
   * again, in either direction. A live pact ends (reason SAFETY, which, like
   * any leave, isn't penalised). Takes the pact id so user ids stay hidden.
   */
  async blockPartner(userId: string, pactId: string) {
    const pact = await this.getOwnedPact(userId, pactId);
    const partnerId = this.partnerOf(pact, userId);

    await this.db.block.createMany({
      data: [{ blockerId: userId, blockedId: partnerId }],
      skipDuplicates: true,
    });

    const live = LIVE_STATUSES.includes(pact.status);
    if (live) {
      await this.endPact(userId, pactId, EndPactReasonDto.SAFETY);
    }
    return { blocked: true, endedPact: live };
  }

  async nudgePartner(userId: string, pactId: string) {
    const pact = await this.getOwnedPact(userId, pactId);
    if (!LIVE_STATUSES.includes(pact.status)) {
      throw new BadRequestException('Pact is not active');
    }

    const partnerId = this.partnerOf(pact, userId);
    const partnerToday = await this.localToday(partnerId);
    const partnerCheckIn = await this.db.dailyCheckIn.findUnique({
      where: { userId_date: { userId: partnerId, date: partnerToday } },
      select: { status: true },
    });
    if (!NUDGEABLE_TODAY.includes(partnerCheckIn?.status ?? 'PENDING')) {
      throw new BadRequestException('Your partner has already settled today');
    }

    const claimed = await claimNotification(
      this.db,
      userId,
      'NUDGE_SENT',
      await this.localToday(userId),
    );
    if (!claimed) {
      throw new ConflictException('You already nudged your partner today');
    }

    await this.db.pactEvent.create({
      data: { pactId: pact.id, actorUserId: userId, type: 'NUDGE_SENT' },
    });
    this.notifications.notifyUser(partnerId, 'partner:nudge', {});

    const partner = await this.db.user.findUnique({
      where: { id: partnerId },
      select: {
        email: true,
        anonymousProfile: { select: { emailReminders: true } },
      },
    });
    const emailed =
      !!partner?.email &&
      partner.anonymousProfile?.emailReminders !== false &&
      (await this.mail.sendNudge(partner.email));

    return { nudged: true, emailed };
  }

  // ─── Identity Reveal ────────────────────────────────────

  async setRevealConsent(
    userId: string,
    pactId: string,
    dto: RevealConsentDto,
  ) {
    const pact = await this.getOwnedPact(userId, pactId);

    if (!LIVE_STATUSES.includes(pact.status)) {
      throw new BadRequestException('Pact is not active');
    }
    if (pact.status === 'REVEALED') {
      throw new BadRequestException('Identity already revealed');
    }
    if (
      !pact.revealEligibleAt ||
      new Date(pact.revealEligibleAt) > new Date()
    ) {
      throw new BadRequestException('Pact is not yet eligible for reveal');
    }

    // Consent is revocable until reveal completes
    await this.db.revealConsent.upsert({
      where: { pactId_userId: { pactId: pact.id, userId } },
      create: { pactId: pact.id, userId, consent: dto.consent },
      update: { consent: dto.consent, decidedAt: new Date() },
    });

    // No partner-visible event is recorded for an individual decision. Even a
    // value-free REVEAL_REQUESTED entry leaks a decline: a partner who already
    // said yes would see this user's entry appear without a reveal following.

    // Reveal only when BOTH have consented
    const consents = await this.db.revealConsent.findMany({
      where: { pactId: pact.id, consent: true },
    });

    const bothConsented =
      consents.length === 2 &&
      new Set(consents.map((c: any) => c.userId)).size === 2;

    if (bothConsented) {
      // Conditional so two simultaneous final consents reveal (and notify) once.
      const { count } = await this.db.pact.updateMany({
        where: { id: pact.id, status: { in: ['ACTIVE', 'AT_RISK'] } },
        data: { status: 'REVEALED' },
      });
      if (count === 0) {
        const current = await this.db.pact.findUnique({
          where: { id: pact.id },
          select: { status: true },
        });
        return { revealed: current?.status === 'REVEALED' };
      }
      await this.db.pactEvent.create({
        data: { pactId: pact.id, type: 'REVEAL_COMPLETED', metadata: {} },
      });

      this.notifications.notifyUser(pact.userAId, 'pact:revealed', {
        pactId: pact.id,
      });
      this.notifications.notifyUser(pact.userBId, 'pact:revealed', {
        pactId: pact.id,
      });

      return { revealed: true };
    }

    // Never leak the partner's decision state
    return { revealed: false, recorded: true };
  }

  // ─── End Pact ───────────────────────────────────────────

  /**
   * Leave a pact. Leaving is never penalised (only ghosting is). The reason
   * is kept in the PACT_ENDED event for product analytics and is never shown
   * to the partner.
   */
  async endPact(userId: string, pactId: string, reason?: EndPactReasonDto) {
    const pact = await this.getOwnedPact(userId, pactId);

    if (!LIVE_STATUSES.includes(pact.status)) {
      throw new BadRequestException('Pact is already ended');
    }

    const ended = await this.db.pact.update({
      where: { id: pact.id },
      data: {
        status: 'ENDED',
        endedAt: new Date(),
        endReason: 'USER_LEFT',
      },
    });

    await this.db.pactEvent.create({
      data: {
        pactId: pact.id,
        actorUserId: userId,
        type: 'PACT_ENDED',
        metadata: { reason: 'USER_LEFT', leaveReason: reason ?? null },
      },
    });

    const partnerId = this.partnerOf(pact, userId);
    this.notifications.notifyUser(partnerId, 'pact:ended', {
      reason: 'PARTNER_LEFT',
    });

    return ended;
  }

  // ─── Helpers ────────────────────────────────────────────

  private findLivePact(userId: string) {
    return this.db.pact.findFirst({
      where: {
        status: { in: LIVE_STATUSES },
        OR: [{ userAId: userId }, { userBId: userId }],
      },
    });
  }

  private async getOwnedPact(userId: string, pactId: string) {
    const pact = await this.db.pact.findUnique({ where: { id: pactId } });

    if (!pact) {
      throw new NotFoundException('Pact not found');
    }
    if (pact.userAId !== userId && pact.userBId !== userId) {
      throw new ForbiddenException('Not a member of this pact');
    }
    return pact;
  }

  private partnerOf(pact: any, userId: string): string {
    return pact.userAId === userId ? pact.userBId : pact.userAId;
  }

  private async localToday(userId: string): Promise<string> {
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
      select: { timezone: true },
    });
    return localDateString(profile?.timezone ?? 'UTC');
  }
}
