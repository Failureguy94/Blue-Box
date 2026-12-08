import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { StudyService } from '../study/study.service.js';
import { localDateString, shiftDateString } from '../common/utils/date.util.js';
import { JOB_LOCK_KEYS, withJobLock } from '../common/utils/job-lock.js';

type PrismaDelegate = any;

export interface CloseOutResult {
  skipped: boolean;
  checked: number;
  processed: number;
  failed: number;
}

/**
 * Closes out each pact member's previous day, in their own time zone.
 *
 * Missed days, AT_RISK and the ghost rule live in
 * StudyService.backfillMissedDays, which used to run only when the silent
 * user themselves came back. A user who simply stopped opening the app was
 * never marked missed, and their partner waited on "pending" forever.
 *
 * Runs every 15 minutes: local midnight falls on :30 or :45 in some zones
 * (India is UTC+5:30), and every step is idempotent.
 */
@Injectable()
export class CloseOutService {
  private readonly logger = new Logger(CloseOutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly study: StudyService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  @Cron('*/15 * * * *', { name: 'close-out' })
  async handleCron() {
    try {
      const result = await this.run();
      if (!result.skipped && (result.processed > 0 || result.failed > 0)) {
        this.logger.log(
          `close-out: checked ${result.checked}, processed ${result.processed}, failed ${result.failed}`,
        );
      }
    } catch (err) {
      this.logger.error('close-out run failed', err as Error);
    }
  }

  async run(now: Date = new Date()): Promise<CloseOutResult> {
    const locked = await withJobLock(this.db, JOB_LOCK_KEYS.closeOut, () =>
      this.closeOutAll(now),
    );
    return locked.ran
      ? locked.result
      : { skipped: true, checked: 0, processed: 0, failed: 0 };
  }

  private async closeOutAll(now: Date): Promise<CloseOutResult> {
    const pacts: { userAId: string; userBId: string }[] =
      await this.db.pact.findMany({
        where: { status: { in: ['ACTIVE', 'AT_RISK', 'REVEALED'] } },
        select: { userAId: true, userBId: true },
      });
    const userIds = [...new Set(pacts.flatMap((p) => [p.userAId, p.userBId]))];
    if (userIds.length === 0) {
      return { skipped: false, checked: 0, processed: 0, failed: 0 };
    }

    const profiles: { userId: string; timezone: string }[] =
      await this.db.anonymousProfile.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, timezone: true },
      });
    const tzOf = new Map(profiles.map((p) => [p.userId, p.timezone]));

    const todayOf = new Map(
      userIds.map((id) => [id, localDateString(tzOf.get(id) ?? 'UTC', now)]),
    );
    const yesterdayOf = new Map(
      userIds.map((id) => [id, shiftDateString(todayOf.get(id)!, -1)]),
    );

    // A user whose yesterday is already settled (completed, missed or rested)
    // was closed out by an earlier run or by their own check-in, and risk
    // escalation ran then. Skip them to keep each run cheap.
    const earliest = [...yesterdayOf.values()].sort()[0];
    const recent: { userId: string; date: string; status: string }[] =
      await this.db.dailyCheckIn.findMany({
        where: { userId: { in: userIds }, date: { gte: earliest } },
        select: { userId: true, date: true, status: true },
      });
    const settled = new Set(
      recent
        .filter(
          (r) => r.date === yesterdayOf.get(r.userId) && r.status !== 'PENDING',
        )
        .map((r) => r.userId),
    );

    let processed = 0;
    let failed = 0;
    for (const userId of userIds) {
      if (settled.has(userId)) continue;
      try {
        await this.study.backfillMissedDays(userId, todayOf.get(userId)!);
        processed++;
      } catch (err) {
        failed++;
        this.logger.warn(
          `close-out failed for one user: ${(err as Error).message}`,
        );
      }
    }

    return { skipped: false, checked: userIds.length, processed, failed };
  }
}
