import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { randomBytes, createHash, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto, LoginDto, VerifyEmailDto, ResetPasswordDto } from './dto';
import { JwtPayload, RefreshTokenPayload, TokenResponse } from './interfaces';
import { SessionsService } from '../sessions/sessions.service';

const BCRYPT_ROUNDS = 12;
const OTP_EXPIRY_MINUTES = 10;
const RESET_TOKEN_EXPIRY_HOURS = 1;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly sessionsService: SessionsService,
  ) {}

  // ─── Registration ───────────────────────────────────────

  async register(dto: RegisterDto): Promise<{ message: string }> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
      },
    });

    // Generate and store OTP
    const otp = this.generateOtp();
    const otpHash = this.hashToken(otp);

    await this.prisma.emailVerification.create({
      data: {
        userId: user.id,
        otpHash,
        expiresAt: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000),
      },
    });

    // TODO: Send OTP via email service
    this.logger.log(`[DEV] OTP for ${dto.email}: ${otp}`);

    return { message: 'Verification email sent' };
  }

  // ─── Email Verification ─────────────────────────────────

  async verifyEmail(
    dto: VerifyEmailDto,
    deviceInfo: string,
    ipAddress: string,
  ): Promise<TokenResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new BadRequestException('Invalid verification request');
    }

    const verification = await this.prisma.emailVerification.findFirst({
      where: {
        userId: user.id,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification) {
      throw new BadRequestException('OTP expired or not found');
    }

    // Timing-safe comparison to prevent timing attacks
    const otpHash = this.hashToken(dto.otp);
    const isValid = this.timingSafeCompare(otpHash, verification.otpHash);

    if (!isValid) {
      throw new BadRequestException('Invalid OTP');
    }

    // Activate user and clean up
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { status: 'ACTIVE' },
      }),
      this.prisma.emailVerification.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    return this.createSessionAndTokens(
      user.id,
      user.role,
      deviceInfo,
      ipAddress,
    );
  }

  // ─── Login ──────────────────────────────────────────────

  async login(
    dto: LoginDto,
    deviceInfo: string,
    ipAddress: string,
  ): Promise<TokenResponse> {
    // Generic message prevents email enumeration
    const genericError = 'Invalid credentials';

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException(genericError);
    }

    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException(genericError);
    }

    return this.createSessionAndTokens(
      user.id,
      user.role,
      deviceInfo,
      ipAddress,
    );
  }

  // ─── Google OAuth ───────────────────────────────────────

  async googleLogin(
    googleUser: {
      googleId: string;
      email: string;
      displayName: string;
      avatarUrl: string | null;
    },
    deviceInfo: string,
    ipAddress: string,
  ): Promise<TokenResponse> {
    let user = await this.prisma.user.findUnique({
      where: { googleId: googleUser.googleId },
    });

    if (!user) {
      // Check if email already exists (link accounts)
      user = await this.prisma.user.findUnique({
        where: { email: googleUser.email },
      });

      if (user) {
        // Link Google to existing account
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: googleUser.googleId,
            avatarUrl: user.avatarUrl ?? googleUser.avatarUrl,
            authProviders: { push: 'GOOGLE' },
            status: 'ACTIVE', // Auto-verify via Google
          },
        });
      } else {
        // Create new user
        user = await this.prisma.user.create({
          data: {
            email: googleUser.email,
            displayName: googleUser.displayName,
            avatarUrl: googleUser.avatarUrl,
            googleId: googleUser.googleId,
            authProviders: ['GOOGLE'],
            status: 'ACTIVE', // Google-verified email
          },
        });
      }
    }

    return this.createSessionAndTokens(
      user.id,
      user.role,
      deviceInfo,
      ipAddress,
    );
  }

  // ─── Token Refresh ──────────────────────────────────────

  async refreshTokens(
    refreshToken: string,
    deviceInfo: string,
    ipAddress: string,
  ): Promise<TokenResponse> {
    let payload: RefreshTokenPayload;

    try {
      payload = this.jwtService.verify<RefreshTokenPayload>(refreshToken, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Validate session exists in Redis
    const session = await this.sessionsService.getSession(payload.sessionId);

    if (!session) {
      throw new UnauthorizedException('Session expired');
    }

    // Check token family for reuse detection
    const isValid = await this.sessionsService.validateRefreshToken(
      payload.sessionId,
      refreshToken,
    );

    if (!isValid) {
      // Possible token theft — revoke entire family
      this.logger.warn(
        `Refresh token reuse detected for user ${payload.sub}, revoking all sessions`,
      );
      await this.sessionsService.revokeAllSessions(payload.sub);
      throw new UnauthorizedException(
        'Token reuse detected — all sessions revoked',
      );
    }

    // Rotate: issue new tokens, invalidate old refresh token
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return this.createSessionAndTokens(
      user.id,
      user.role,
      deviceInfo,
      ipAddress,
      payload.sessionId, // Reuse same sessionId
    );
  }

  // ─── Password Reset ────────────────────────────────────

  async forgotPassword(email: string): Promise<{ message: string }> {
    // Always return success to prevent email enumeration
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (user) {
      const token = randomBytes(32).toString('hex');
      const tokenHash = this.hashToken(token);

      await this.prisma.passwordReset.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(
            Date.now() + RESET_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000,
          ),
        },
      });

      // TODO: Send reset email with token
      this.logger.log(`[DEV] Reset token for ${email}: ${token}`);
    }

    return {
      message:
        'If an account with that email exists, a reset link has been sent',
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = this.hashToken(dto.token);

    const resetRecord = await this.prisma.passwordReset.findFirst({
      where: {
        tokenHash,
        expiresAt: { gt: new Date() },
      },
    });

    if (!resetRecord) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash: newPasswordHash },
      }),
      this.prisma.passwordReset.deleteMany({
        where: { userId: resetRecord.userId },
      }),
    ]);

    // Force re-login on all devices
    await this.sessionsService.revokeAllSessions(resetRecord.userId);

    return { message: 'Password reset successful' };
  }

  // ─── Logout ─────────────────────────────────────────────

  async logout(sessionId: string): Promise<void> {
    await this.sessionsService.revokeSession(sessionId);
  }

  // ─── Helpers ────────────────────────────────────────────

  private async createSessionAndTokens(
    userId: string,
    role: string,
    deviceInfo: string,
    ipAddress: string,
    existingSessionId?: string,
  ): Promise<TokenResponse> {
    const sessionId = existingSessionId ?? uuidv4();
    const tokenFamily = uuidv4();

    // Build tokens
    const accessPayload: JwtPayload = {
      sub: userId,
      role,
      sessionId,
    };

    const accessToken = this.jwtService.sign(accessPayload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRY', '15m'),
    });

    const refreshPayload: RefreshTokenPayload = {
      sub: userId,
      sessionId,
      tokenFamily,
    };

    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRY', '7d'),
    });

    // Store session in Redis
    await this.sessionsService.createSession({
      sessionId,
      userId,
      deviceInfo,
      ipAddress,
      tokenFamily,
      refreshToken,
    });

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
      },
    });

    return {
      accessToken,
      // refreshToken is set via HttpOnly cookie in the controller
      user,
      _refreshToken: refreshToken,
    } as TokenResponse & { _refreshToken: string };
  }

  private generateOtp(): string {
    // Cryptographically random 6-digit OTP
    const bytes = randomBytes(3);
    const num = parseInt(bytes.toString('hex'), 16) % 1000000;
    return num.toString().padStart(6, '0');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private timingSafeCompare(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  }
}
