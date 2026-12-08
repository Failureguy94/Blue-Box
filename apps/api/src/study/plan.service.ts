import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../websocket/notifications.service.js';
import { localDateString } from '../common/utils/date.util.js';
import {
  CONTACT_INFO_MESSAGE,
  findContactInfo,
} from '../common/utils/contact-filter.js';

type PrismaDelegate = any;

export const MAX_PLAN_TASKS = 3;

export type PlanTaskKind =
  'CHAPTERS' | 'QUESTIONS' | 'PAGES' | 'LECTURES' | 'MOCK_TEST' | 'REVISION';

export interface PlanTaskInput {
  subject: string;
  kind: PlanTaskKind;
  quantity: number;
}

/** The only plan fields a partner ever sees. */
export interface PlanTaskView {
  id: string;
  subject: string;
  kind: PlanTaskKind;
  quantity: number;
  done: boolean;
}

const VIEW_FIELDS = {
  id: true,
  subject: true,
  kind: true,
  quantity: true,
  done: true,
} as const;

const LIVE_STATUSES = ['ACTIVE', 'AT_RISK', 'REVEALED'];

/**
 * Today's plan: up to 3 structured tasks per local day. Editable until the
 * day is checked in; tasks can be ticked off any time that day.
 */
@Injectable()
export class PlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  async getToday(userId: string) {
    const today = await this.localToday(userId);
    return {
      date: today,
      locked: await this.isCheckedIn(userId, today),
      tasks: await this.tasksFor(userId, today),
    };
  }

  /** A user's plan for a given date, partner-safe fields only. */
  tasksFor(userId: string, date: string): Promise<PlanTaskView[]> {
    return this.db.dailyPlanTask.findMany({
      where: { userId, date },
      orderBy: { position: 'asc' },
      select: VIEW_FIELDS,
    });
  }

  /** Replace today's plan. Ticks survive for tasks that didn't change. */
  async setToday(userId: string, tasks: PlanTaskInput[]) {
    if (tasks.length > MAX_PLAN_TASKS) {
      throw new BadRequestException(
        `A day's plan has at most ${MAX_PLAN_TASKS} tasks`,
      );
    }
    const cleaned = tasks.map((t) => ({ ...t, subject: t.subject.trim() }));
    for (const t of cleaned) {
      if (!t.subject) {
        throw new BadRequestException('Each task needs a subject');
      }
      if (findContactInfo(t.subject)) {
        throw new BadRequestException(`Plan subjects ${CONTACT_INFO_MESSAGE}`);
      }
    }

    const today = await this.localToday(userId);
    if (await this.isCheckedIn(userId, today)) {
      throw new ConflictException(
        "Today is already checked in, so its plan can't change",
      );
    }

    const previous: PlanTaskView[] = await this.tasksFor(userId, today);
    const sameTask = (a: PlanTaskInput, b: PlanTaskInput) =>
      a.subject.toLowerCase() === b.subject.toLowerCase() &&
      a.kind === b.kind &&
      a.quantity === b.quantity;
    const pact = await this.findLivePact(userId);

    await this.db.$transaction([
      this.db.dailyPlanTask.deleteMany({ where: { userId, date: today } }),
      this.db.dailyPlanTask.createMany({
        data: cleaned.map((t, position) => ({
          userId,
          pactId: pact?.id ?? null,
          date: today,
          position,
          subject: t.subject,
          kind: t.kind,
          quantity: t.quantity,
          done: previous.some((p) => p.done && sameTask(p, t)),
        })),
      }),
    ]);

    if (pact) {
      // One feed line per day: when the plan is first set.
      if (previous.length === 0 && cleaned.length > 0) {
        await this.db.pactEvent.create({
          data: {
            pactId: pact.id,
            actorUserId: userId,
            type: 'PLAN_SET',
            metadata: { date: today, tasks: cleaned.length },
          },
        });
      }
      this.notifications.notifyUser(
        this.partnerOf(pact, userId),
        'partner:plan_updated',
        {},
      );
    }
    return this.getToday(userId);
  }

  /** Tick (or untick) one of today's tasks. */
  async setDone(userId: string, taskId: string, done: boolean) {
    const today = await this.localToday(userId);
    const task = await this.db.dailyPlanTask.findUnique({
      where: { id: taskId },
    });
    if (!task || task.userId !== userId || task.date !== today) {
      throw new NotFoundException("Task not found in today's plan");
    }
    if (task.done === done) return this.getToday(userId);

    await this.db.dailyPlanTask.update({
      where: { id: task.id },
      data: { done },
    });

    const pact = await this.findLivePact(userId);
    if (pact) {
      if (done) {
        await this.db.pactEvent.create({
          data: {
            pactId: pact.id,
            actorUserId: userId,
            type: 'PLAN_TASK_DONE',
            metadata: {
              subject: task.subject,
              kind: task.kind,
              quantity: task.quantity,
            },
          },
        });
      }
      this.notifications.notifyUser(
        this.partnerOf(pact, userId),
        'partner:plan_updated',
        {},
      );
    }
    return this.getToday(userId);
  }

  private async isCheckedIn(userId: string, date: string) {
    const row = await this.db.dailyCheckIn.findUnique({
      where: { userId_date: { userId, date } },
      select: { status: true },
    });
    return row?.status === 'COMPLETED';
  }

  private findLivePact(
    userId: string,
  ): Promise<{ id: string; userAId: string; userBId: string } | null> {
    return this.db.pact.findFirst({
      where: {
        status: { in: LIVE_STATUSES },
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      select: { id: true, userAId: true, userBId: true },
    });
  }

  private partnerOf(
    pact: { userAId: string; userBId: string },
    userId: string,
  ) {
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
