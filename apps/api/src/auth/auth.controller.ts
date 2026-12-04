import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Req,
  Res,
  Param,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import * as express from 'express';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service.js';
import { RegisterDto, LoginDto } from './dto/index.js';
import { Public, CurrentUser } from './decorators/index.js';

// Credential endpoints are the brute-force target, so they get a far lower
// per-IP budget than the app-wide default.
const CREDENTIAL_THROTTLE = { default: { limit: 10, ttl: 60_000 } };
const REFRESH_THROTTLE = { default: { limit: 30, ttl: 60_000 } };

// Cookie configuration — extracted for consistency
const REFRESH_COOKIE_NAME = 'bb_refresh_token';
const REFRESH_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const REFRESH_COOKIE_PATH = '/api/v1/auth';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  // ─── Registration ───────────────────────────────────────

  @Public()
  @Throttle(CREDENTIAL_THROTTLE)
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new account and sign in' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    const result = await this.authService.register(
      dto,
      req.headers['user-agent'] ?? 'unknown',
      req.ip ?? 'unknown',
    );

    this.setRefreshCookie(res, result._refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  // ─── Login ──────────────────────────────────────────────

  @Public()
  @Throttle(CREDENTIAL_THROTTLE)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    const result = await this.authService.login(
      dto,
      req.headers['user-agent'] ?? 'unknown',
      req.ip ?? 'unknown',
    );

    this.setRefreshCookie(res, result._refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  // ─── Token Refresh ──────────────────────────────────────

  @Public()
  @Throttle(REFRESH_THROTTLE)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate the refresh cookie for a new access token' })
  async refresh(
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    const cookies = (req as any).cookies as Record<string, string> | undefined;
    const refreshToken = cookies?.[REFRESH_COOKIE_NAME];

    if (!refreshToken) {
      this.clearRefreshCookie(res);
      throw new UnauthorizedException('No refresh token provided');
    }

    try {
      const result = await this.authService.refreshTokens(
        refreshToken,
        req.headers['user-agent'] ?? 'unknown',
        req.ip ?? 'unknown',
      );

      this.setRefreshCookie(res, result._refreshToken);
      return { accessToken: result.accessToken, user: result.user };
    } catch (error) {
      // The cookie is dead either way — don't leave the client replaying it.
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  // ─── Logout ─────────────────────────────────────────────

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout current session' })
  async logout(
    @CurrentUser('sessionId') sessionId: string,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    await this.authService.logout(sessionId);
    this.clearRefreshCookie(res);
    return { message: 'Logged out successfully' };
  }

  // ─── Sessions ───────────────────────────────────────────

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all active sessions' })
  async getSessions(
    @CurrentUser('id') userId: string,
    @CurrentUser('sessionId') currentSessionId: string,
  ) {
    return this.authService.listSessions(userId, currentSessionId);
  }

  @Delete('sessions/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific session' })
  async revokeSession(
    @Param('id') sessionId: string,
    @CurrentUser('id') userId: string,
  ) {
    await this.authService.revokeSessionForUser(sessionId, userId);
    return { message: 'Session revoked' };
  }

  @Delete('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all sessions except current' })
  async revokeAllSessions(
    @CurrentUser('id') userId: string,
    @CurrentUser('sessionId') currentSessionId: string,
  ) {
    await this.authService.revokeOtherSessions(userId, currentSessionId);
    return { message: 'All other sessions revoked' };
  }

  // ─── Profile ────────────────────────────────────────────

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  getMe(@CurrentUser() user: Record<string, unknown>) {
    return user;
  }

  // ─── Cookie Helpers ─────────────────────────────────────

  private setRefreshCookie(res: express.Response, refreshToken: string) {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...this.refreshCookieOptions(),
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
  }

  private clearRefreshCookie(res: express.Response) {
    res.clearCookie(REFRESH_COOKIE_NAME, this.refreshCookieOptions());
  }

  /**
   * `strict` only works when the web app and API share a site (e.g.
   * app.example.com + api.example.com). With the web app on a different site
   * (e.g. *.vercel.app calling *.onrender.com) the browser would never send
   * the cookie, so COOKIE_SAME_SITE=none is needed there. Browsers reject
   * SameSite=None cookies that are not Secure, so `none` forces Secure.
   */
  private refreshCookieOptions(): express.CookieOptions {
    const sameSite = this.configService.get<'strict' | 'lax' | 'none'>(
      'COOKIE_SAME_SITE',
      'strict',
    );
    return {
      httpOnly: true,
      secure:
        sameSite === 'none' ||
        this.configService.get<string>('NODE_ENV') === 'production',
      sameSite,
      path: REFRESH_COOKIE_PATH,
    };
  }
}
