import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReliabilityService } from './reliability.service.js';
import { NotificationsService } from '../websocket/notifications.service.js';
import { StartSessionDto, CompleteSessionDto } from './dto/study.dto.js';
import { localDateString, shiftDateString } from '../common/utils/date.util.js';
import { clampLimit } from '../common/utils/pagination.util.js';

type PrismaDelegate = any;

/** Consecutive missed check-in days before a pact is flagged AT_RISK. */
const AT_RISK_MISSED_DAYS = 2;
/** Consecutive missed days before a pact is auto-ended as ghosted. */
const GHOSTED_MISSED_DAYS = 5;

@Injectable()
export class StudyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reliability: ReliabilityService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  // ─── Study Sessions ─────────────────────────────────────

  async startSession(userId: string, dto: StartSessionDto) {
    const active = await this.db.studySession.findFirst({
      where: { userId, status: 'ACTIVE' },
    });

    if (active) {
      throw new ConflictException('A session is already active');
    }

    const pact = await this.findActivePact(userId);

    const session = await this.db.studySession.create({
      data: {
        userId,
        pactId: pact?.id ?? null,
        plannedMinutes: dto.plannedMinutes,
      },
    });

    if (pact) {
      const partnerId = this.partnerOf(pact, userId);
      await this.recordPactEvent(pact.id, userId, 'SESSION_STARTED', {
        sessionId: session.id,
        plannedMinutes: dto.plannedMinutes,
      });
      this.notifications.notifyUser(partnerId, 'partner:session_started', {
        plannedMinutes: dto.plannedMinutes,
      });
    }

    return session;
  }

  getActiveSession(userId: string) {
    return this.db.studySession.findFirst({
      where: { userId, status: 'ACTIVE' },
    });
  }

  async completeSession(
    userId: string,
    sessionId: string,
    dto: CompleteSessionDto,
  ) {
    const session = await this.getOwnedActiveSession(userId, sessionId);

    const elapsedMinutes = Math.floor(
      (Date.now() - new Date(session.startedAt).getTime()) / 60_000,
    );
    const completedMinutes = Math.min(
      dto.completedMinutes ?? elapsedMinutes,
      Math.max(elapsedMinutes, 1),
      session.plannedMinutes,
    );

    // Conditional on ACTIVE so a double-submitted "complete" cannot roll the
    // same minutes into the check-in twice.
    const { count } = await this.db.studySession.updateMany({
      where: { id: session.id, status: 'ACTIVE' },
      data: {
        status: 'COMPLETED',
        endedAt: new Date(),
        completedMinutes,
      },
    });
    if (count === 0) {
      throw new BadRequestException('Session is not active');
    }
    const updated = await this.db.studySession.findUnique({
      where: { id: session.id },
    });

    // Roll minutes into today's check-in record (PENDING until user checks in)
    const timezone = await this.userTimezone(userId);
    const today = localDateString(timezone);

    await this.db.dailyCheckIn.upsert({
      where: { userId_date: { userId, date: today } },
      create: {
        userId,
        pactId: session.pactId,
        date: today,
        studyMinutes: completedMinutes,
      },
      update: { studyMinutes: { increment: completedMinutes } },
    });

    if (session.pactId) {
      const pact = await this.db.pact.findUnique({
        where: { id: session.pactId },
      });
      if (pact && ['ACTIVE', 'AT_RISK', 'REVEALED'].includes(pact.status)) {
        const partnerId = this.partnerOf(pact, userId);
        await this.recordPactEvent(pact.id, userId, 'SESSION_COMPLETED', {
          sessionId: session.id,
          completedMinutes,
        });
        this.notifications.notifyUser(partnerId, 'partner:session_completed', {
          completedMinutes,
        });
      }
    }

    await this.reliability.recomputeStats(userId);
    return updated;
  }

  async cancelSession(userId: string, sessionId: string) {
    const session = await this.getOwnedActiveSession(userId, sessionId);

    return this.db.studySession.update({
      where: { id: session.id },
      data: { status: 'CANCELLED', endedAt: new Date() },
    });
  }

  getSessionHistory(userId: string, limit?: number) {
    return this.db.studySession.findMany({
      where: { userId, status: { not: 'ACTIVE' } },
      orderBy: { startedAt: 'desc' },
      take: clampLimit(limit, 30, 100),
    });
  }

  // ─── Daily Check-In ─────────────────────────────────────

  async getTodayCheckIn(userId: string) {
    const timezone = await this.userTimezone(userId);
    const today = localDateString(timezone);

    const checkIn = await this.db.dailyCheckIn.findUnique({
      where: { userId_date: { userId, date: today } },
    });

    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
      select: { dailyStudyTargetMinutes: true },
    });

    return {
      date: today,
      status: checkIn?.status ?? 'PENDING',
      studyMinutes: checkIn?.studyMinutes ?? 0,
      dailyTargetMinutes: profile?.dailyStudyTargetMinutes ?? 0,
    };
  }

  async completeCheckIn(userId: string) {
    const timezone = await this.userTimezone(userId);
    const today = localDateString(timezone);

    // Backfill any silent gap days as MISSED before completing today,
    // so streak and reliability reflect reality.
    await this.backfillMissedDays(userId, today);

    const existing = await this.db.dailyCheckIn.findUnique({
      where: { userId_date: { userId, date: today } },
    });

    if (existing?.status === 'COMPLETED') {
      throw new ConflictException('Already checked in today');
    }

    const pact = await this.findActivePact(userId);

    const checkIn = await this.db.dailyCheckIn.upsert({
      where: { userId_date: { userId, date: today } },
      create: {
        userId,
        pactId: pact?.id ?? null,
        date: today,
        status: 'COMPLETED',
      },
      update: { status: 'COMPLETED', pactId: existing?.pactId ?? pact?.id },
    });

    if (pact) {
      const partnerId = this.partnerOf(pact, userId);
      await this.recordPactEvent(pact.id, userId, 'CHECK_IN_COMPLETED', {
        date: today,
        studyMinutes: checkIn.studyMinutes,
      });
      this.notifications.notifyUser(partnerId, 'partner:check_in_completed', {
        date: today,
      });

      // A completed check-in de-escalates AT_RISK status
      if (pact.status === 'AT_RISK') {
        await this.db.pact.update({
          where: { id: pact.id },
          data: { status: 'ACTIVE' },
        });
      }
    }

    const stats = await this.reliability.recomputeStats(userId);
    return { checkIn, stats };
  }

  async getCheckInHistory(userId: string, limit?: number) {
    const timezone = await this.userTimezone(userId);
    const today = localDateString(timezone);
    await this.backfillMissedDays(userId, today);

    return this.db.dailyCheckIn.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
      take: clampLimit(limit, 60, 180),
    });
  }

  /**
   * Marks every un-recorded or still-PENDING day between the user's
   * first check-in (or pact start) and yesterday as MISSED.
   * Escalates the active pact to AT_RISK / ghost-ended when thresholds hit.
   */
  async backfillMissedDays(userId: string, today: string) {
    const pact = await this.findActivePact(userId);
    // Only records BEFORE today anchor the window. Completing a focus session
    // creates today's PENDING row; anchoring on that would skip every silent
    // gap day before it, so those days would never be marked MISSED.
    const lastRecord = await this.db.dailyCheckIn.findFirst({
      where: { userId, date: { lt: today } },
      orderBy: { date: 'desc' },
    });

    // Determine where the accountability window starts
    let windowStart: string | null = null;
    if (lastRecord) {
      windowStart =
        lastRecord.status === 'PENDING'
          ? lastRecord.date
          : shiftDateString(lastRecord.date, 1);
    } else if (pact) {
      const timezone = await this.userTimezone(userId);
      windowStart = localDateString(timezone, new Date(pact.startedAt));
    }

    if (!windowStart || windowStart >= today) {
      await this.escalatePactRisk(userId, pact, today);
      return;
    }

    // Mark each gap day (up to yesterday) as MISSED
    const updates: any[] = [];
    for (let d = windowStart; d < today; d = shiftDateString(d, 1)) {
      updates.push(
        this.db.dailyCheckIn.upsert({
          where: { userId_date: { userId, date: d } },
          create: {
            userId,
            pactId: pact?.id ?? null,
            date: d,
            status: 'MISSED',
          },
          update: { status: 'MISSED' },
        }),
      );
      // Safety bound — never backfill more than 90 days in one pass
      if (updates.length >= 90) break;
    }

    if (updates.length > 0) {
      await this.db.$transaction(updates);
      if (pact) {
        await this.recordPactEvent(pact.id, userId, 'CHECK_IN_MISSED', {
          missedDays: updates.length,
        });
      }
      await this.reliability.recomputeStats(userId);
    }

    await this.escalatePactRisk(userId, pact, today);
  }

  // ─── Pact Risk Escalation ───────────────────────────────

  private async escalatePactRisk(
    userId: string,
    pact: any,
    today: string,
  ): Promise<void> {
    if (!pact || !['ACTIVE', 'AT_RISK', 'REVEALED'].includes(pact.status)) {
      return;
    }

    // Count consecutive missed days ending yesterday. Days before this pact
    // started belong to the user's previous history (possibly a pact that was
    // just ghost-ended), so they must not count against the new pact.
    const pactStart = localDateString(
      await this.userTimezone(userId),
      new Date(pact.startedAt),
    );
    let consecutiveMissed = 0;
    let d = shiftDateString(today, -1);
    for (let i = 0; i < GHOSTED_MISSED_DAYS && d >= pactStart; i++) {
      const record = await this.db.dailyCheckIn.findUnique({
        where: { userId_date: { userId, date: d } },
      });
      if (record?.status === 'MISSED') {
        consecutiveMissed++;
        d = shiftDateString(d, -1);
      } else {
        break;
      }
    }

    const partnerId = this.partnerOf(pact, userId);

    if (consecutiveMissed >= GHOSTED_MISSED_DAYS) {
      await this.db.pact.update({
        where: { id: pact.id },
        data: {
          status: 'ENDED',
          endedAt: new Date(),
          endReason: 'GHOSTED',
        },
      });
      await this.recordPactEvent(pact.id, userId, 'PACT_ENDED', {
        reason: 'GHOSTED',
      });
      this.notifications.notifyUser(partnerId, 'pact:ended', {
        reason: 'GHOSTED',
      });
      await this.reliability.recomputeStats(userId);
    } else if (
      consecutiveMissed >= AT_RISK_MISSED_DAYS &&
      pact.status === 'ACTIVE'
    ) {
      await this.db.pact.update({
        where: { id: pact.id },
        data: { status: 'AT_RISK' },
      });
      await this.recordPactEvent(pact.id, userId, 'PACT_AT_RISK', {
        consecutiveMissed,
      });
      this.notifications.notifyUser(partnerId, 'pact:at_risk', {});
    }
  }

  // ─── Helpers ────────────────────────────────────────────

  private async getOwnedActiveSession(userId: string, sessionId: string) {
    const session = await this.db.studySession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.userId !== userId) {
      throw new NotFoundException('Session not found');
    }
    if (session.status !== 'ACTIVE') {
      throw new BadRequestException('Session is not active');
    }
    return session;
  }

  private findActivePact(userId: string) {
    return this.db.pact.findFirst({
      where: {
        status: { in: ['ACTIVE', 'AT_RISK', 'REVEALED'] },
        OR: [{ userAId: userId }, { userBId: userId }],
      },
    });
  }

  private partnerOf(pact: any, userId: string): string {
    return pact.userAId === userId ? pact.userBId : pact.userAId;
  }

  private async userTimezone(userId: string): Promise<string> {
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
      select: { timezone: true },
    });
    return profile?.timezone ?? 'UTC';
  }

  private async recordPactEvent(
    pactId: string,
    actorUserId: string,
    type: string,
    metadata: Record<string, unknown> = {},
  ) {
    await this.db.pactEvent.create({
      data: { pactId, actorUserId, type, metadata },
    });
  }
}
