import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface SessionData {
  userId: string;
  deviceInfo: string;
  ipAddress: string;
  tokenFamily: string;
  refreshToken: string;
  createdAt: string;
  lastActiveAt: string;
}

interface CreateSessionParams {
  sessionId: string;
  userId: string;
  deviceInfo: string;
  ipAddress: string;
  tokenFamily: string;
  refreshToken: string;
}

const SESSION_PREFIX = 'session:';
const USER_SESSIONS_PREFIX = 'user_sessions:';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);
  private readonly redis: Redis;

  constructor(private readonly configService: ConfigService) {
    this.redis = new Redis({
      host: this.configService.get<string>('REDIS_HOST', 'localhost'),
      port: this.configService.get<number>('REDIS_PORT', 6379),
      password: this.configService.get<string>('REDIS_PASSWORD', ''),
    });

    this.redis.on('error', (err) => {
      this.logger.error('Redis connection error', err);
    });
  }

  // ─── Create Session ─────────────────────────────────────

  async createSession(params: CreateSessionParams): Promise<void> {
    const {
      sessionId,
      userId,
      deviceInfo,
      ipAddress,
      tokenFamily,
      refreshToken,
    } = params;
    const now = new Date().toISOString();

    const sessionData: SessionData = {
      userId,
      deviceInfo,
      ipAddress,
      tokenFamily,
      refreshToken,
      createdAt: now,
      lastActiveAt: now,
    };

    const pipeline = this.redis.pipeline();

    // Store session data
    pipeline.set(
      `${SESSION_PREFIX}${sessionId}`,
      JSON.stringify(sessionData),
      'EX',
      SESSION_TTL_SECONDS,
    );

    // Add sessionId to user's session set
    pipeline.sadd(`${USER_SESSIONS_PREFIX}${userId}`, sessionId);
    pipeline.expire(`${USER_SESSIONS_PREFIX}${userId}`, SESSION_TTL_SECONDS);

    await pipeline.exec();
  }

  // ─── Get Session ────────────────────────────────────────

  async getSession(sessionId: string): Promise<SessionData | null> {
    const data = await this.redis.get(`${SESSION_PREFIX}${sessionId}`);
    if (!data) return null;
    return JSON.parse(data) as SessionData;
  }

  // ─── Validate Refresh Token ─────────────────────────────

  async validateRefreshToken(
    sessionId: string,
    refreshToken: string,
  ): Promise<boolean> {
    const session = await this.getSession(sessionId);
    if (!session) return false;

    // Compare stored refresh token with the one presented
    return session.refreshToken === refreshToken;
  }

  // ─── List User Sessions ─────────────────────────────────

  async getUserSessions(
    userId: string,
  ): Promise<
    Array<
      { sessionId: string } & Omit<SessionData, 'refreshToken' | 'tokenFamily'>
    >
  > {
    const sessionIds = await this.redis.smembers(
      `${USER_SESSIONS_PREFIX}${userId}`,
    );

    const sessions: Array<{
      sessionId: string;
      deviceInfo: string;
      ipAddress: string;
      userId: string;
      createdAt: string;
      lastActiveAt: string;
    }> = [];

    for (const sessionId of sessionIds) {
      const session = await this.getSession(sessionId);
      if (session && session.userId === userId) {
        // Never expose refreshToken or tokenFamily to the client
        sessions.push({
          sessionId,
          deviceInfo: session.deviceInfo,
          ipAddress: session.ipAddress,
          userId: session.userId,
          createdAt: session.createdAt,
          lastActiveAt: session.lastActiveAt,
        });
      } else {
        // Stale reference — clean up
        await this.redis.srem(`${USER_SESSIONS_PREFIX}${userId}`, sessionId);
      }
    }

    return sessions;
  }

  // ─── Revoke Session ─────────────────────────────────────

  async revokeSession(sessionId: string): Promise<void> {
    const session = await this.getSession(sessionId);
    if (session) {
      await this.redis.del(`${SESSION_PREFIX}${sessionId}`);
      await this.redis.srem(
        `${USER_SESSIONS_PREFIX}${session.userId}`,
        sessionId,
      );
    }
  }

  // ─── Revoke Session (with ownership check) ──────────────

  async revokeSessionForUser(sessionId: string, userId: string): Promise<void> {
    const session = await this.getSession(sessionId);
    if (!session || session.userId !== userId) {
      throw new ForbiddenException('Cannot revoke this session');
    }
    await this.revokeSession(sessionId);
  }

  // ─── Revoke All Sessions ────────────────────────────────

  async revokeAllSessions(userId: string): Promise<void> {
    const sessionIds = await this.redis.smembers(
      `${USER_SESSIONS_PREFIX}${userId}`,
    );

    if (sessionIds.length > 0) {
      const pipeline = this.redis.pipeline();
      for (const id of sessionIds) {
        pipeline.del(`${SESSION_PREFIX}${id}`);
      }
      pipeline.del(`${USER_SESSIONS_PREFIX}${userId}`);
      await pipeline.exec();
    }
  }

  // ─── Revoke All Except Current ──────────────────────────

  async revokeAllSessionsExcept(
    userId: string,
    currentSessionId: string,
  ): Promise<void> {
    const sessionIds = await this.redis.smembers(
      `${USER_SESSIONS_PREFIX}${userId}`,
    );

    const pipeline = this.redis.pipeline();
    for (const id of sessionIds) {
      if (id !== currentSessionId) {
        pipeline.del(`${SESSION_PREFIX}${id}`);
        pipeline.srem(`${USER_SESSIONS_PREFIX}${userId}`, id);
      }
    }
    await pipeline.exec();
  }
}
