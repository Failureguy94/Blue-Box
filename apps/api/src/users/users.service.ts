import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateProfileDto, UpdateProfileDto } from './dto/index.js';
import {
  CONTACT_INFO_MESSAGE,
  findContactInfo,
} from '../common/utils/contact-filter.js';

// Helper type to access Prisma model delegates via casting
type PrismaDelegate = any;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  // ─── Profile ────────────────────────────────────────────

  async createProfile(userId: string, dto: CreateProfileDto) {
    const existing = await this.db.anonymousProfile.findUnique({
      where: { userId },
    });

    if (existing) {
      throw new ConflictException('Profile already exists');
    }

    this.validateSchedule(dto.scheduleStartMinutes, dto.scheduleEndMinutes);
    this.rejectContactInfo(dto);

    const anonymousCode = await this.generateAnonymousCode();

    const [profile] = await this.db.$transaction([
      this.db.anonymousProfile.create({
        data: {
          userId,
          anonymousCode,
          age: dto.age,
          gender: dto.gender,
          timezone: dto.timezone,
          studyGoal: dto.studyGoal,
          scheduleStartMinutes: dto.scheduleStartMinutes,
          scheduleEndMinutes: dto.scheduleEndMinutes,
          dailyStudyTargetMinutes: dto.dailyStudyTargetMinutes,
          bio: dto.bio ?? '',
          examDate: dto.examDate ?? null,
          emailReminders: dto.emailReminders ?? true,
        },
      }),
      this.db.accountabilityStats.upsert({
        where: { userId },
        create: { userId },
        update: {},
      }),
    ]);

    return profile;
  }

  async getProfile(userId: string) {
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    return profile;
  }

  /** Returns null instead of throwing — used for onboarding checks. */
  findProfile(userId: string) {
    return this.db.anonymousProfile.findUnique({ where: { userId } });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const before = await this.getProfile(userId);

    // A moderator checked the selfie against the declared age and gender, and
    // matching relies on them, so they cannot change after submission.
    const changesVerifiedFields =
      (dto.age !== undefined && dto.age !== before.age) ||
      (dto.gender !== undefined && dto.gender !== before.gender);
    if (changesVerifiedFields) {
      const verification = await this.db.identityVerification.findUnique({
        where: { userId },
        select: { status: true },
      });
      if (
        verification?.status === 'PENDING' ||
        verification?.status === 'APPROVED'
      ) {
        throw new BadRequestException(
          'Age and gender cannot be changed after identity verification',
        );
      }
    }

    this.rejectContactInfo(dto);

    if (
      dto.scheduleStartMinutes !== undefined ||
      dto.scheduleEndMinutes !== undefined
    ) {
      const current = await this.getProfile(userId);
      this.validateSchedule(
        dto.scheduleStartMinutes ?? current.scheduleStartMinutes,
        dto.scheduleEndMinutes ?? current.scheduleEndMinutes,
      );
    }

    return this.db.anonymousProfile.update({
      where: { userId },
      data: dto,
    });
  }

  // ─── Stats ──────────────────────────────────────────────

  async getStats(userId: string) {
    const stats = await this.db.accountabilityStats.findUnique({
      where: { userId },
    });

    if (!stats) {
      throw new NotFoundException(
        'Stats not found — complete onboarding first',
      );
    }

    return stats;
  }

  /**
   * Public accountability view of a user, safe to show a partner.
   * Never exposes email, display name, or any private identity.
   */
  /** Bio and study goal are shown to partners: no contact details. */
  private rejectContactInfo(dto: { bio?: string; studyGoal?: string }) {
    if (dto.studyGoal && findContactInfo(dto.studyGoal)) {
      throw new BadRequestException(`Your study goal ${CONTACT_INFO_MESSAGE}`);
    }
    if (dto.bio && findContactInfo(dto.bio)) {
      throw new BadRequestException(`Your bio ${CONTACT_INFO_MESSAGE}`);
    }
  }

  async getPartnerView(userId: string) {
    const [profile, stats, verification] = await Promise.all([
      this.getProfile(userId),
      this.db.accountabilityStats.findUnique({ where: { userId } }),
      this.db.identityVerification.findUnique({
        where: { userId },
        select: { status: true },
      }),
    ]);

    return {
      anonymousCode: profile.anonymousCode,
      age: profile.age,
      timezone: profile.timezone,
      studyGoal: profile.studyGoal,
      scheduleStartMinutes: profile.scheduleStartMinutes,
      scheduleEndMinutes: profile.scheduleEndMinutes,
      dailyStudyTargetMinutes: profile.dailyStudyTargetMinutes,
      bio: profile.bio,
      examDate: profile.examDate,
      currentStreak: stats?.currentStreak ?? 0,
      longestStreak: stats?.longestStreak ?? 0,
      reliabilityScore: stats?.reliabilityScore ?? 100,
      averageStudyMinutes: stats?.averageStudyMinutes ?? 0,
      identityVerified: verification?.status === 'APPROVED',
    };
  }

  // ─── Helpers ────────────────────────────────────────────

  /** A window may run past midnight (end before start) but not be empty. */
  private validateSchedule(start: number, end: number) {
    if (end % 1440 === start % 1440 && !(start === 0 && end === 1440)) {
      throw new BadRequestException(
        'Your study window must start and end at different times',
      );
    }
  }

  /** Generates a unique "Partner #XXXX" style code. */
  private async generateAnonymousCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = `Partner #${randomInt(1000, 10000)}`;
      const taken = await this.db.anonymousProfile.findUnique({
        where: { anonymousCode: code },
      });
      if (!taken) return code;
    }
    // Fall back to a wider range if the 4-digit space is congested
    return `Partner #${randomInt(10000, 1000000)}`;
  }
}
