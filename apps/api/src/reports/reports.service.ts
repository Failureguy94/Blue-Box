import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../websocket/notifications.service.js';
import { MailService } from '../mail/mail.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { shiftDateString } from '../common/utils/date.util.js';

export type ReportAction = 'DISMISS' | 'WARN' | 'END_PACT' | 'SUSPEND';

const STATUS_FOR_ACTION: Record<ReportAction, string> = {
  DISMISS: 'DISMISSED',
  WARN: 'ACTIONED',
  END_PACT: 'ACTIONED',
  SUSPEND: 'ACTIONED',
};

const LIVE_STATUSES = ['ACTIVE', 'AT_RISK', 'REVEALED'];

type PrismaDelegate = any;

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  /**
   * Users can only report their pact partner — there is no browsing,
   * so a pact is the only way two users ever interact.
   */
  async createReport(reporterUserId: string, dto: CreateReportDto) {
    const pact = await this.db.pact.findUnique({
      where: { id: dto.pactId },
    });

    if (!pact) {
      throw new NotFoundException('Pact not found');
    }
    if (pact.userAId !== reporterUserId && pact.userBId !== reporterUserId) {
      throw new ForbiddenException('Not a member of this pact');
    }

    const reportedUserId =
      pact.userAId === reporterUserId ? pact.userBId : pact.userAId;

    return this.db.report.create({
      data: {
        pactId: pact.id,
        reporterUserId,
        reportedUserId,
        reason: dto.reason,
        details: dto.details ?? '',
      },
      select: {
        id: true,
        reason: true,
        status: true,
        createdAt: true,
      },
    });
  }

  getMyReports(userId: string) {
    return this.db.report.findMany({
      where: { reporterUserId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        reason: true,
        details: true,
        status: true,
        createdAt: true,
      },
    });
  }

  // ─── Moderator review ───────────────────────────────────

  /**
   * Open reports, oldest first, with what a moderator needs to decide: both
   * sides' anonymous profile text, the pact's recent activity, reactions and
   * plan subjects, and how often the reported user was reported before.
   */
  async listOpen() {
    const reports = await this.db.report.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });

    return Promise.all(
      reports.map(async (r: any) => {
        const side = (id: string | null) =>
          id === r.reporterUserId
            ? 'reporter'
            : id === r.reportedUserId
              ? 'reported'
              : null;
        const profileOf = (userId: string) =>
          this.db.anonymousProfile.findUnique({
            where: { userId },
            select: { anonymousCode: true, bio: true, studyGoal: true },
          });
        const since = shiftDateString(
          new Date().toISOString().slice(0, 10),
          -7,
        );

        const [reporter, reported, reportedUser, priorReports, pact] =
          await Promise.all([
            profileOf(r.reporterUserId),
            profileOf(r.reportedUserId),
            this.db.user.findUnique({
              where: { id: r.reportedUserId },
              select: { status: true },
            }),
            this.db.report.count({
              where: { reportedUserId: r.reportedUserId, id: { not: r.id } },
            }),
            r.pactId
              ? this.db.pact.findUnique({
                  where: { id: r.pactId },
                  select: { id: true, status: true, startedAt: true },
                })
              : null,
          ]);

        const [events, reactions, plans] = pact
          ? await Promise.all([
              this.db.pactEvent.findMany({
                where: { pactId: pact.id },
                orderBy: { createdAt: 'desc' },
                take: 20,
                select: {
                  type: true,
                  createdAt: true,
                  actorUserId: true,
                  metadata: true,
                },
              }),
              this.db.reaction.findMany({
                where: { pactId: pact.id },
                orderBy: { createdAt: 'desc' },
                take: 20,
                select: { type: true, createdAt: true, senderUserId: true },
              }),
              this.db.dailyPlanTask.findMany({
                where: {
                  userId: { in: [r.reporterUserId, r.reportedUserId] },
                  date: { gte: since },
                },
                orderBy: { date: 'desc' },
                select: { userId: true, date: true, subject: true },
              }),
            ])
          : [[], [], []];

        return {
          id: r.id,
          reason: r.reason,
          details: r.details,
          createdAt: r.createdAt,
          priorReports,
          reporter,
          reported: { ...reported, status: reportedUser?.status ?? null },
          pact,
          events: events.map((e: any) => ({
            type: e.type,
            createdAt: e.createdAt,
            by: side(e.actorUserId),
            metadata: e.metadata,
          })),
          reactions: reactions.map((x: any) => ({
            type: x.type,
            createdAt: x.createdAt,
            by: side(x.senderUserId),
          })),
          planSubjects: plans.map((t: any) => ({
            by: side(t.userId),
            date: t.date,
            subject: t.subject,
          })),
        };
      }),
    );
  }

  /**
   * Act on an open report. The status change is conditional on OPEN, so two
   * moderators can't both act on the same report.
   *  - DISMISS: no action.
   *  - WARN: tell the reported user (in-app, and by email when configured).
   *  - END_PACT: end the report's pact if it's still live (MODERATION).
   *  - SUSPEND: suspend the reported user (every API call is refused from
   *    then on), end their live pact and drop them from the queue.
   */
  async review(reviewerId: string, reportId: string, action: ReportAction) {
    const report = await this.db.report.findUnique({ where: { id: reportId } });
    if (!report || report.status !== 'OPEN') {
      throw new NotFoundException('No open report with that id');
    }
    if (
      report.reporterUserId === reviewerId ||
      report.reportedUserId === reviewerId
    ) {
      throw new ForbiddenException('You cannot review a report you are in');
    }

    const { count } = await this.db.report.updateMany({
      where: { id: reportId, status: 'OPEN' },
      data: {
        status: STATUS_FOR_ACTION[action],
        action,
        reviewerId,
        reviewedAt: new Date(),
      },
    });
    if (count === 0) {
      throw new ConflictException('This report was already reviewed');
    }

    const target = report.reportedUserId;
    switch (action) {
      case 'WARN':
        await this.warn(target);
        break;
      case 'END_PACT':
        if (report.pactId) await this.endPactByModeration(report.pactId);
        break;
      case 'SUSPEND':
        await this.suspend(target);
        break;
      default:
        break;
    }

    this.logger.log(`Report ${reportId}: ${action} by ${reviewerId}`);
    return { id: reportId, status: STATUS_FOR_ACTION[action], action };
  }

  private async warn(userId: string) {
    this.notifications.notifyUser(userId, 'moderation:warning', {});
    if (!this.mail.enabled) return;
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (user?.email) await this.mail.sendModerationWarning(user.email);
  }

  private async suspend(userId: string) {
    await this.db.user.update({
      where: { id: userId },
      data: { status: 'SUSPENDED' },
    });
    await this.db.matchQueueEntry.updateMany({
      where: { userId, status: 'WAITING' },
      data: { status: 'CANCELLED' },
    });
    const live = await this.db.pact.findMany({
      where: {
        status: { in: LIVE_STATUSES },
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      select: { id: true },
    });
    for (const p of live) await this.endPactByModeration(p.id);
  }

  /** End a live pact as MODERATION and tell both partners. */
  private async endPactByModeration(pactId: string) {
    const pact = await this.db.pact.findUnique({ where: { id: pactId } });
    if (!pact) return;
    const { count } = await this.db.pact.updateMany({
      where: { id: pactId, status: { in: LIVE_STATUSES } },
      data: { status: 'ENDED', endedAt: new Date(), endReason: 'MODERATION' },
    });
    if (count === 0) return;
    await this.db.pactEvent.create({
      data: {
        pactId,
        actorUserId: null,
        type: 'PACT_ENDED',
        metadata: { reason: 'MODERATION' },
      },
    });
    for (const userId of [pact.userAId, pact.userBId]) {
      this.notifications.notifyUser(userId, 'pact:ended', {
        reason: 'MODERATION',
      });
    }
  }
}
