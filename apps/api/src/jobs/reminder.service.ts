import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import {
  localDateString,
  timezoneOffsetMinutes,
} from '../common/utils/date.util.js';
import {
  localMinuteOfDay,
  reminderMinute,
} from '../common/utils/schedule.util.js';
import { JOB_LOCK_KEYS, withJobLock } from '../common/utils/job-lock.js';
import { claimNotification } from '../notifications/notification-log.js';

type PrismaDelegate = any;

export interface ReminderResult {
  skipped: boolean;
  mailEnabled: boolean;
  due: number;
  sent: number;
}

/** Day statuses that need no reminder. REST is declared rest (rest days). */
const SETTLED_TODAY = ['COMPLETED', 'REST'];

/**
 * Emails pact members who haven't checked in, an hour before their study
 * window ends (see reminderMinute). At most one reminder per user per local
 * day, enforced by NotificationLog.
 */
@Injectable()
export class ReminderService {
  private readonly logger = new Logger(ReminderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  @Cron('*/15 * * * *', { name: 'reminders' })
  async handleCron() {
    try {
      const result = await this.run();
      if (result.sent > 0) {
        this.logger.log(`reminders: sent ${result.sent} of ${result.due} due`);
      }
    } catch (err) {
      this.logger.error('reminders run failed', err as Error);
    }
  }

  async run(now: Date = new Date()): Promise<ReminderResult> {
    if (!this.mail.enabled) {
      return { skipped: true, mailEnabled: false, due: 0, sent: 0 };
    }
    const locked = await withJobLock(this.db, JOB_LOCK_KEYS.reminders, () =>
      this.sendDue(now),
    );
    return locked.ran
      ? locked.result
      : { skipped: true, mailEnabled: true, due: 0, sent: 0 };
  }

  private async sendDue(now: Date): Promise<ReminderResult> {
    const pacts: { userAId: string; userBId: string }[] =
      await this.db.pact.findMany({
        where: { status: { in: ['ACTIVE', 'AT_RISK', 'REVEALED'] } },
        select: { userAId: true, userBId: true },
      });
    const userIds = [...new Set(pacts.flatMap((p) => [p.userAId, p.userBId]))];
    if (userIds.length === 0) {
      return { skipped: false, mailEnabled: true, due: 0, sent: 0 };
    }

    const profiles: {
      userId: string;
      timezone: string;
      scheduleStartMinutes: number;
      scheduleEndMinutes: number;
    }[] = await this.db.anonymousProfile.findMany({
      where: { userId: { in: userIds }, emailReminders: true },
      select: {
        userId: true,
        timezone: true,
        scheduleStartMinutes: true,
        scheduleEndMinutes: true,
      },
    });

    // Whose reminder time has passed today, in their own time zone?
    const due = profiles
      .filter((p) => {
        const minute = localMinuteOfDay(
          now,
          timezoneOffsetMinutes(p.timezone, now),
        );
        return (
          minute >= reminderMinute(p.scheduleStartMinutes, p.scheduleEndMinutes)
        );
      })
      .map((p) => ({
        userId: p.userId,
        today: localDateString(p.timezone, now),
      }));
    if (due.length === 0) {
      return { skipped: false, mailEnabled: true, due: 0, sent: 0 };
    }

    const todays: { userId: string; date: string; status: string }[] =
      await this.db.dailyCheckIn.findMany({
        where: {
          userId: { in: due.map((d) => d.userId) },
          date: { in: [...new Set(due.map((d) => d.today))] },
        },
        select: { userId: true, date: true, status: true },
      });
    const settled = new Set(
      todays
        .filter((r) => SETTLED_TODAY.includes(r.status))
        .map((r) => `${r.userId}|${r.date}`),
    );
    const needed = due.filter((d) => !settled.has(`${d.userId}|${d.today}`));

    const users: { id: string; email: string }[] = await this.db.user.findMany({
      where: { id: { in: needed.map((d) => d.userId) } },
      select: { id: true, email: true },
    });
    const emailOf = new Map(users.map((u) => [u.id, u.email]));

    let sent = 0;
    for (const { userId, today } of needed) {
      const email = emailOf.get(userId);
      if (!email) continue;
      // Claim before sending: a failed send is not retried, but a reminder is
      // never sent twice.
      if (
        !(await claimNotification(this.db, userId, 'STUDY_REMINDER', today))
      ) {
        continue;
      }
      if (await this.mail.sendStudyReminder(email)) sent++;
    }

    return { skipped: false, mailEnabled: true, due: needed.length, sent };
  }
}
