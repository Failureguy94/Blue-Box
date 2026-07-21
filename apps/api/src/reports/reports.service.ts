import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';

type PrismaDelegate = any;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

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
}
