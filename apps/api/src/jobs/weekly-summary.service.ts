import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import { NotificationsService } from '../websocket/notifications.service.js';
import { WeeklyReviewService } from '../pacts/weekly-review.service.js';
import { JOB_LOCK_KEYS, withJobLock } from '../common/utils/job-lock.js';
import { claimNotification } from '../notifications/notification-log.js';

type PrismaDelegate = any;

export interface WeeklySummaryResult {
  skipped: boolean;
  /** Users told about a newly completed week this run. */
  notified: number;
  emailed: number;
}

/**
 * When a pact week ends (in each user's own time zone), tell each partner
 * once: a socket event, a WEEK_COMPLETED feed entry, and a summary email if
 * they have reminders on. NotificationLog (WEEKLY_SUMMARY, last day of the
 * week) makes each user's summary happen once.
 */
@Injectable()
export class WeeklySummaryService {
  private readonly logger = new Logger(WeeklySummaryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: WeeklyReviewService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  @Cron('*/15 * * * *', { name: 'weekly-summary' })
  async handleCron() {
    try {
      const result = await this.run();
      if (result.notified > 0) {
        this.logger.log(
          `weekly-summary: ${result.notified} notified, ${result.emailed} emailed`,
        );
      }
    } catch (err) {
      this.logger.error('weekly-summary run failed', err as Error);
    }
  }

  async run(now: Date = new Date()): Promise<WeeklySummaryResult> {
    const locked = await withJobLock(this.db, JOB_LOCK_KEYS.weeklySummary, () =>
      this.notifyDue(now),
    );
    return locked.ran
      ? locked.result
      : { skipped: true, notified: 0, emailed: 0 };
  }

  private async notifyDue(now: Date): Promise<WeeklySummaryResult> {
    const pacts: {
      id: string;
      userAId: string;
      userBId: string;
      startedAt: Date;
    }[] = await this.db.pact.findMany({
      where: { status: { in: ['ACTIVE', 'AT_RISK', 'REVEALED'] } },
      select: { id: true, userAId: true, userBId: true, startedAt: true },
    });

    let notified = 0;
    let emailed = 0;
    for (const pact of pacts) {
      for (const userId of [pact.userAId, pact.userBId]) {
        try {
          const review = await this.reviews.buildReview(pact, userId, now);
          // Only weeks that just ended; never backfill old ones.
          if (!review?.open) continue;
          if (
            !(await claimNotification(
              this.db,
              userId,
              'WEEKLY_SUMMARY',
              review.to,
            ))
          ) {
            continue;
          }
          notified++;

          // One feed entry per pact week, from whichever side gets there first.
          const logged = await this.db.pactEvent.findFirst({
            where: {
              pactId: pact.id,
              type: 'WEEK_COMPLETED',
              metadata: { path: ['weekIndex'], equals: review.weekIndex },
            },
            select: { id: true },
          });
          if (!logged) {
            await this.db.pactEvent.create({
              data: {
                pactId: pact.id,
                actorUserId: null,
                type: 'WEEK_COMPLETED',
                metadata: { weekIndex: review.weekIndex },
              },
            });
          }
          this.notifications.notifyUser(userId, 'pact:week_completed', {
            weekIndex: review.weekIndex,
          });

          if (this.mail.enabled) {
            const user = await this.db.user.findUnique({
              where: { id: userId },
              select: {
                email: true,
                anonymousProfile: { select: { emailReminders: true } },
              },
            });
            if (
              user?.email &&
              user.anonymousProfile?.emailReminders !== false &&
              (await this.mail.sendWeeklySummary(user.email, review))
            ) {
              emailed++;
            }
          }
        } catch (err) {
          this.logger.error(
            `weekly-summary failed for pact ${pact.id}`,
            err as Error,
          );
        }
      }
    }
    return { skipped: false, notified, emailed };
  }
}
