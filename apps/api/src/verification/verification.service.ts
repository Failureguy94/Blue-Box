import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../websocket/notifications.service.js';
import { PhotoCrypto } from './photo-crypto.js';

type PrismaDelegate = any;

/** How long a user has to take the selfie after receiving a gesture. */
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
/** Bounds for an uploaded JPEG. Tiny files are not real camera captures. */
const MIN_PHOTO_BYTES = 5 * 1024;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
/** Submissions allowed before a user has to contact support. */
const MAX_ATTEMPTS = 5;

/**
 * Each gesture must be clearly checkable in a single photo. Left/right is
 * avoided because front cameras mirror the preview.
 */
export const GESTURES = [
  'Hold up two fingers (a peace sign) next to your face',
  'Hold up three fingers next to your face',
  'Give a thumbs up next to your face',
  'Touch your nose with one finger',
  'Put your open hand flat on top of your head',
  'Cover one eye with your hand',
  'Hold up an open palm with all five fingers next to your face',
  'Point at the camera with one finger',
] as const;

export type VerificationStatus =
  'NONE' | 'CHALLENGED' | 'PENDING' | 'APPROVED' | 'REJECTED';

/**
 * Identity verification: a live selfie showing a server-chosen gesture,
 * reviewed by a moderator. The gesture proves the photo was taken for this
 * challenge (not downloaded); the review checks that a real person matches
 * the declared age and gender. The approved selfie is the face revealed to a
 * partner, so the face someone earns is the face that was verified.
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);
  private readonly crypto: PhotoCrypto;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    configService: ConfigService,
  ) {
    this.crypto = new PhotoCrypto(
      configService.getOrThrow<string>('IDENTITY_PHOTO_KEY'),
    );
  }

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  // ─── User flow ──────────────────────────────────────────

  async getMyStatus(userId: string) {
    const row = await this.db.identityVerification.findUnique({
      where: { userId },
      select: {
        status: true,
        gesture: true,
        challengeExpiresAt: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        attempts: true,
      },
    });

    if (!row) {
      return {
        status: 'NONE' as VerificationStatus,
        attemptsLeft: MAX_ATTEMPTS,
      };
    }

    const challengeLive =
      row.status === 'CHALLENGED' &&
      new Date(row.challengeExpiresAt).getTime() > Date.now();

    return {
      status: row.status as VerificationStatus,
      gesture: challengeLive ? row.gesture : null,
      challengeExpiresAt: challengeLive ? row.challengeExpiresAt : null,
      submittedAt: row.submittedAt,
      reviewedAt: row.reviewedAt,
      rejectionReason:
        row.status === 'REJECTED' || row.status === 'CHALLENGED'
          ? row.rejectionReason
          : null,
      attemptsLeft: Math.max(0, MAX_ATTEMPTS - row.attempts),
    };
  }

  /** Issues (or re-issues) a random gesture the selfie must show. */
  async issueChallenge(userId: string) {
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) {
      throw new BadRequestException('Complete onboarding before verifying');
    }

    const existing = await this.db.identityVerification.findUnique({
      where: { userId },
      select: { status: true, attempts: true },
    });
    if (existing?.status === 'APPROVED') {
      throw new ConflictException('You are already verified');
    }
    if (existing?.status === 'PENDING') {
      throw new ConflictException('Your selfie is already being reviewed');
    }
    if ((existing?.attempts ?? 0) >= MAX_ATTEMPTS) {
      throw new ForbiddenException(
        'Too many verification attempts. Contact support to verify.',
      );
    }

    const gesture = GESTURES[randomInt(GESTURES.length)];
    const challengeExpiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

    // Status goes back to CHALLENGED; a previous rejection reason is kept so
    // the user still sees what to fix while retaking.
    await this.db.identityVerification.upsert({
      where: { userId },
      create: { userId, gesture, challengeExpiresAt },
      update: { status: 'CHALLENGED', gesture, challengeExpiresAt },
    });

    return { gesture, challengeExpiresAt };
  }

  async submitSelfie(userId: string, photo: unknown) {
    if (!Buffer.isBuffer(photo) || photo.length === 0) {
      throw new BadRequestException(
        'Send the selfie as a JPEG body with Content-Type: image/jpeg',
      );
    }
    if (!isJpeg(photo)) {
      throw new BadRequestException('The selfie must be a JPEG image');
    }
    if (photo.length < MIN_PHOTO_BYTES) {
      throw new BadRequestException('The selfie is too small to review');
    }
    if (photo.length > MAX_PHOTO_BYTES) {
      throw new BadRequestException('The selfie must be under 2 MB');
    }

    const row = await this.db.identityVerification.findUnique({
      where: { userId },
      select: { status: true, challengeExpiresAt: true },
    });
    if (!row || row.status !== 'CHALLENGED') {
      throw new BadRequestException('Start a new verification first');
    }
    if (new Date(row.challengeExpiresAt).getTime() <= Date.now()) {
      throw new BadRequestException(
        'This gesture has expired. Start again to get a new one.',
      );
    }

    // Snapshot what the user claims, so the reviewer checks the face against
    // the age and gender that matching will rely on.
    const profile = await this.db.anonymousProfile.findUnique({
      where: { userId },
      select: { age: true, gender: true },
    });
    if (!profile) {
      throw new BadRequestException('Complete onboarding before verifying');
    }

    // Conditional on CHALLENGED so a double submit cannot count twice.
    const { count } = await this.db.identityVerification.updateMany({
      where: { userId, status: 'CHALLENGED' },
      data: {
        status: 'PENDING',
        photo: this.crypto.encrypt(photo),
        declaredAge: profile.age,
        declaredGender: profile.gender,
        submittedAt: new Date(),
        reviewedAt: null,
        reviewerId: null,
        rejectionReason: null,
        attempts: { increment: 1 },
      },
    });
    if (count === 0) {
      throw new ConflictException('This selfie was already submitted');
    }

    return { status: 'PENDING' as VerificationStatus };
  }

  async isVerified(userId: string): Promise<boolean> {
    const row = await this.db.identityVerification.findUnique({
      where: { userId },
      select: { status: true },
    });
    return row?.status === 'APPROVED';
  }

  // ─── Moderator review ───────────────────────────────────

  async listPending() {
    const rows = await this.db.identityVerification.findMany({
      where: { status: 'PENDING' },
      orderBy: { submittedAt: 'asc' },
      take: 50,
      select: {
        id: true,
        gesture: true,
        declaredAge: true,
        declaredGender: true,
        submittedAt: true,
        attempts: true,
        user: {
          select: { anonymousProfile: { select: { anonymousCode: true } } },
        },
      },
    });

    return rows.map((r: any) => ({
      id: r.id,
      gesture: r.gesture,
      declaredAge: r.declaredAge,
      declaredGender: r.declaredGender,
      submittedAt: r.submittedAt,
      attempts: r.attempts,
      anonymousCode: r.user?.anonymousProfile?.anonymousCode ?? null,
    }));
  }

  async getPhotoForReview(id: string): Promise<Buffer> {
    const row = await this.db.identityVerification.findUnique({
      where: { id },
      select: { status: true, photo: true },
    });
    if (!row || row.status !== 'PENDING' || !row.photo) {
      throw new NotFoundException('No selfie awaiting review');
    }
    return this.crypto.decrypt(Buffer.from(row.photo));
  }

  async review(
    reviewerId: string,
    id: string,
    decision: 'APPROVE' | 'REJECT',
    reason?: string,
  ) {
    const row = await this.db.identityVerification.findUnique({
      where: { id },
      select: { userId: true, status: true },
    });
    if (!row || row.status !== 'PENDING') {
      throw new NotFoundException('No selfie awaiting review');
    }
    if (row.userId === reviewerId) {
      throw new ForbiddenException('You cannot review your own verification');
    }

    const approved = decision === 'APPROVE';
    // Conditional so two moderators deciding at once cannot both win.
    const { count } = await this.db.identityVerification.updateMany({
      where: { id, status: 'PENDING' },
      data: approved
        ? {
            status: 'APPROVED',
            reviewedAt: new Date(),
            reviewerId,
            rejectionReason: null,
          }
        : {
            status: 'REJECTED',
            reviewedAt: new Date(),
            reviewerId,
            rejectionReason: reason ?? 'Verification was not approved',
            // A rejected selfie has no further use; do not keep the face.
            photo: null,
          },
    });
    if (count === 0) {
      throw new ConflictException('This verification was already reviewed');
    }

    this.logger.log(
      `Verification ${id} ${approved ? 'approved' : 'rejected'} by ${reviewerId}`,
    );
    this.notifications.notifyUser(row.userId, 'verification:updated', {
      status: approved ? 'APPROVED' : 'REJECTED',
    });

    return { status: approved ? 'APPROVED' : 'REJECTED' };
  }

  // ─── Reveal ─────────────────────────────────────────────

  /**
   * The partner's verified selfie, only once both partners consented to
   * reveal. Returns null when the partner has no approved photo.
   */
  async getRevealedPartnerPhoto(
    userId: string,
    pactId: string,
  ): Promise<Buffer | null> {
    const pact = await this.db.pact.findUnique({ where: { id: pactId } });
    if (!pact) {
      throw new NotFoundException('Pact not found');
    }
    if (pact.userAId !== userId && pact.userBId !== userId) {
      throw new ForbiddenException('Not a member of this pact');
    }
    if (pact.status !== 'REVEALED') {
      throw new ForbiddenException('Identity has not been revealed');
    }

    const partnerId = pact.userAId === userId ? pact.userBId : pact.userAId;
    const row = await this.db.identityVerification.findUnique({
      where: { userId: partnerId },
      select: { status: true, photo: true },
    });
    if (!row || row.status !== 'APPROVED' || !row.photo) return null;

    return this.crypto.decrypt(Buffer.from(row.photo));
  }
}

function isJpeg(buf: Buffer): boolean {
  return (
    buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  );
}
