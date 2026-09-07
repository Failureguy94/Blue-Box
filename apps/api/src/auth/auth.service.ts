import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { v4 as uuidv4 } from 'uuid';
import { createHash, timingSafeEqual } from 'crypto';
import { appendFileSync } from 'fs';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto, LoginDto } from './dto/index.js';
import {
  JwtPayload,
  RefreshTokenPayload,
  TokenResponse,
} from './interfaces/index.js';

/** Fields safe to return to the client. Never includes passwordHash. */
const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  avatarUrl: true,
  role: true,
  status: true,
} as const;

// Helper type to access Prisma model delegates via casting
type PrismaDelegate = any;

export interface SessionSummary {
  sessionId: string;
  deviceInfo: string;
  ipAddress: string;
  createdAt: Date;
  expiresAt: Date;
  current: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /** Prisma accessor — casts to access model delegates */
  private get db(): PrismaDelegate {
    return this.prisma;
  }

  // ─── Registration ───────────────────────────────────────

  /**
   * Phase 1 has no email verification, so the account is created ACTIVE and
   * the caller is logged in immediately. When verification lands, this should
   * create the user as PENDING_VERIFICATION and stop issuing tokens here.
   */
  async register(
    dto: RegisterDto,
    deviceInfo: string,
    ipAddress: string,
  ): Promise<TokenResponse & { _refreshToken: string }> {
    const existing = await this.db.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.db.user.create({
      data: {
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
        authProviders: ['EMAIL'],
        status: 'ACTIVE',
      },
      select: PUBLIC_USER_SELECT,
    });

    return this.issueTokens(user, deviceInfo, ipAddress);
  }

  // ─── Login ──────────────────────────────────────────────

  async login(
    dto: LoginDto,
    deviceInfo: string,
    ipAddress: string,
  ): Promise<TokenResponse & { _refreshToken: string }> {
    // One generic message for every credential failure — prevents email enumeration
    const genericError = 'Invalid credentials';

    // #region agent log
    const dbg = (
      hypothesisId: string,
      message: string,
      data: Record<string, unknown>,
    ) => {
      try {
        appendFileSync(
          '/home/sarthak/Blue-Box/.cursor/debug-a8f14c.log',
          JSON.stringify({
            sessionId: 'a8f14c',
            runId: 'pre-fix',
            hypothesisId,
            location: 'auth.service.ts:login',
            message,
            data,
            timestamp: Date.now(),
          }) + '\n',
        );
      } catch {
        /* ignore debug I/O */
      }
    };
    // #endregion

    try {
      const user = await this.db.user.findUnique({
        where: { email: dto.email },
        select: { ...PUBLIC_USER_SELECT, passwordHash: true },
      });

      // #region agent log
      dbg('C', 'user lookup', {
        found: Boolean(user),
        hasPassword: Boolean(user?.passwordHash),
        status: user?.status ?? null,
        emailLen: dto.email?.length ?? 0,
      });
      // #endregion

      if (!user || !user.passwordHash) {
        throw new UnauthorizedException(genericError);
      }

      if (!(await this.verifyPassword(user.passwordHash, dto.password))) {
        // #region agent log
        dbg('C', 'password verify failed', { status: user.status });
        // #endregion
        throw new UnauthorizedException(genericError);
      }

      if (user.status !== 'ACTIVE') {
        // #region agent log
        dbg('C', 'inactive account', { status: user.status });
        // #endregion
        throw new UnauthorizedException('Account is not active');
      }

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { passwordHash: _passwordHash, ...publicUser } = user;
      const tokens = await this.issueTokens(publicUser, deviceInfo, ipAddress);
      // #region agent log
      dbg('B', 'issueTokens ok', { hasAccess: Boolean(tokens.accessToken) });
      // #endregion
      return tokens;
    } catch (error) {
      // #region agent log
      dbg('B', 'login threw', {
        name: (error as Error)?.name,
        status: (error as { status?: number })?.status ?? null,
        msg: String((error as Error)?.message ?? error).slice(0, 250),
      });
      // #endregion
      throw error;
    }
  }

  // ─── Token Refresh (rotation + reuse detection) ─────────

  async refreshTokens(
    refreshToken: string,
    deviceInfo: string,
    ipAddress: string,
  ): Promise<TokenResponse & { _refreshToken: string }> {
    let payload: RefreshTokenPayload;

    try {
      payload = this.jwtService.verify<RefreshTokenPayload>(refreshToken, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const stored = await this.db.refreshToken.findUnique({
      where: { id: payload.jti },
    });

    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (stored.revokedAt) {
      // `replacedById` set means this token was superseded by a rotation and is
      // now being presented again — a genuine replay, so the whole lineage dies.
      // Revoked with no replacement means the session was ended deliberately
      // (logout or an explicit revoke); that is not an attack, and treating it
      // as one would raise a false alarm every time a client races a logout.
      if (stored.replacedById) {
        this.logger.warn(
          `Refresh token reuse detected for user ${stored.userId}; revoking family ${stored.family}`,
        );
        await this.revokeFamily(stored.family);
        throw new UnauthorizedException(
          'Token reuse detected — all sessions revoked',
        );
      }

      throw new UnauthorizedException('Session has been revoked');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      await this.revokeToken(stored.id);
      throw new UnauthorizedException('Refresh token expired');
    }

    if (
      !this.timingSafeCompare(this.hashToken(refreshToken), stored.tokenHash)
    ) {
      await this.revokeFamily(stored.family);
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.db.user.findUnique({
      where: { id: stored.userId },
      select: PUBLIC_USER_SELECT,
    });

    if (!user || user.status !== 'ACTIVE') {
      await this.revokeFamily(stored.family);
      throw new UnauthorizedException('User not found or inactive');
    }

    return this.issueTokens(
      user,
      deviceInfo,
      ipAddress,
      stored.family,
      stored.id,
    );
  }

  // ─── Logout ─────────────────────────────────────────────

  /**
   * Revokes every refresh token minted from this login. Idempotent — logging
   * out twice is not an error. The current access token stays valid until it
   * expires; that is inherent to stateless JWTs and bounded by the 15m TTL.
   */
  async logout(family: string): Promise<void> {
    await this.revokeFamily(family);
  }

  // ─── Session Management ─────────────────────────────────

  /** One entry per active login (family), derived from the newest live token. */
  async listSessions(
    userId: string,
    currentFamily: string,
  ): Promise<SessionSummary[]> {
    const tokens = await this.db.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    const byFamily = new Map<string, SessionSummary>();

    for (const token of tokens) {
      if (byFamily.has(token.family)) continue;
      byFamily.set(token.family, {
        sessionId: token.family,
        deviceInfo: token.deviceInfo,
        ipAddress: token.ipAddress,
        createdAt: token.createdAt,
        expiresAt: token.expiresAt,
        current: token.family === currentFamily,
      });
    }

    return Array.from(byFamily.values());
  }

  async revokeSessionForUser(family: string, userId: string): Promise<void> {
    const owned = await this.db.refreshToken.findFirst({
      where: { family, userId },
      select: { id: true },
    });

    if (!owned) {
      throw new ForbiddenException('Cannot revoke this session');
    }

    await this.revokeFamily(family);
  }

  async revokeOtherSessions(
    userId: string,
    currentFamily: string,
  ): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: {
        userId,
        family: { not: currentFamily },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  // ─── Helpers ────────────────────────────────────────────

  /**
   * Mints an access token plus a fresh refresh token row. Passing
   * `existingFamily`/`rotatedFromId` performs a rotation: the new row joins the
   * same family and the old row is revoked and linked to it in one transaction.
   */
  private async issueTokens(
    user: TokenResponse['user'],
    deviceInfo: string,
    ipAddress: string,
    existingFamily?: string,
    rotatedFromId?: string,
  ): Promise<TokenResponse & { _refreshToken: string }> {
    const family = existingFamily ?? uuidv4();
    const tokenId = uuidv4();

    const accessPayload: JwtPayload = {
      sub: user.id,
      role: user.role,
      sessionId: family,
    };

    const accessToken = this.jwtService.sign(
      accessPayload as unknown as Record<string, unknown>,
      {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.configService.get<string>(
          'JWT_ACCESS_EXPIRY',
          '15m',
        ) as any,
      },
    );

    const refreshPayload: RefreshTokenPayload = {
      sub: user.id,
      jti: tokenId,
      family,
    };

    const refreshToken = this.jwtService.sign(
      refreshPayload as unknown as Record<string, unknown>,
      {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get<string>(
          'JWT_REFRESH_EXPIRY',
          '30d',
        ) as any,
      },
    );

    const createToken = this.db.refreshToken.create({
      data: {
        id: tokenId,
        userId: user.id,
        // Only the digest is persisted — the token itself never touches the DB.
        tokenHash: this.hashToken(refreshToken),
        family,
        deviceInfo,
        ipAddress,
        expiresAt: this.refreshTokenExpiry(refreshToken),
      },
    });

    if (rotatedFromId) {
      await this.db.$transaction([
        createToken,
        this.db.refreshToken.update({
          where: { id: rotatedFromId },
          data: { revokedAt: new Date(), replacedById: tokenId },
        }),
      ]);
    } else {
      await createToken;
    }

    return { accessToken, user, _refreshToken: refreshToken };
  }

  private async revokeFamily(family: string): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: { family, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async revokeToken(id: string): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * argon2.verify throws (rather than returning false) on a malformed digest,
   * which is what pre-argon2 rows look like. Treat that as a failed login.
   */
  private async verifyPassword(hash: string, password: string) {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** Reads `exp` off the signed token so the row cannot drift from the JWT. */
  private refreshTokenExpiry(refreshToken: string): Date {
    const decoded = this.jwtService.decode(refreshToken);

    if (!decoded?.exp) {
      throw new Error('Refresh token was signed without an expiry claim');
    }

    return new Date(decoded.exp * 1000);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private timingSafeCompare(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  }
}
