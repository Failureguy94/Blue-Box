import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateProfileDto, UpdateProfileDto } from './dto/index.js';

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
    await this.getProfile(userId);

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
  async getPartnerView(userId: string) {
    const [profile, stats] = await Promise.all([
      this.getProfile(userId),
      this.db.accountabilityStats.findUnique({ where: { userId } }),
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
      currentStreak: stats?.currentStreak ?? 0,
      longestStreak: stats?.longestStreak ?? 0,
      reliabilityScore: stats?.reliabilityScore ?? 100,
      averageStudyMinutes: stats?.averageStudyMinutes ?? 0,
    };
  }

  // ─── Helpers ────────────────────────────────────────────

  private validateSchedule(start: number, end: number) {
    if (end <= start) {
      throw new BadRequestException(
        'scheduleEndMinutes must be after scheduleStartMinutes',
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
