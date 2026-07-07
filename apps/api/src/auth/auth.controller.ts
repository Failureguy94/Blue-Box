import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Req,
  Res,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import * as express from 'express';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import {
  RegisterDto,
  LoginDto,
  VerifyEmailDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from './dto/index.js';
import { Public, CurrentUser } from './decorators/index.js';

// Cookie configuration — extracted for consistency
const REFRESH_COOKIE_NAME = 'bb_refresh_token';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionsService: SessionsService,
    private readonly configService: ConfigService,
  ) {}

  // ─── Registration ───────────────────────────────────────

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new account' })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  // ─── Email Verification ─────────────────────────────────

  @Public()
  @Post('verify-email')
  @ApiOperation({ summary: 'Verify email with OTP' })
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    const result = await this.authService.verifyEmail(
      dto,
      req.headers['user-agent'] ?? 'unknown',
      req.ip ?? 'unknown',
    );

    this.setRefreshCookie(res, result._refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  // ─── Login ──────────────────────────────────────────────

  @Public()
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

  // ─── Google OAuth ───────────────────────────────────────

  @Public()
  @Get('google')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Initiate Google OAuth flow' })
  googleAuth() {
    // Guard redirects to Google
  }

  @Public()
  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Google OAuth callback' })
  async googleCallback(
    @Req() req: express.Request,
    @Res() res: express.Response,
  ) {
    const result = await this.authService.googleLogin(
      req.user as {
        googleId: string;
        email: string;
        displayName: string;
        avatarUrl: string | null;
      },
      req.headers['user-agent'] ?? 'unknown',
      req.ip ?? 'unknown',
    );

    this.setRefreshCookie(res, result._refreshToken);

    const frontendUrl = this.configService.get<string>(
      'FRONTEND_URL',
      'http://localhost:5173',
    );
    res.redirect(`${frontendUrl}/auth/callback?token=${result.accessToken}`);
  }

  // ─── Token Refresh ──────────────────────────────────────

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token using refresh cookie' })
  async refresh(
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    const cookies = (req as any).cookies as Record<string, string> | undefined;
    const refreshToken = cookies?.[REFRESH_COOKIE_NAME];

    if (!refreshToken) {
      this.clearRefreshCookie(res);
      return { accessToken: null };
    }

    const result = await this.authService.refreshTokens(
      refreshToken,
      req.headers['user-agent'] ?? 'unknown',
      req.ip ?? 'unknown',
    );

    this.setRefreshCookie(res, result._refreshToken);
    return { accessToken: result.accessToken, user: result.user };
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

  // ─── Password Reset ────────────────────────────────────

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset email' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with token' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  // ─── Sessions ───────────────────────────────────────────

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all active sessions' })
  async getSessions(@CurrentUser('id') userId: string) {
    return this.sessionsService.getUserSessions(userId);
  }

  @Delete('sessions/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific session' })
  async revokeSession(
    @Param('id') sessionId: string,
    @CurrentUser('id') userId: string,
  ) {
    await this.sessionsService.revokeSessionForUser(sessionId, userId);
    return { message: 'Session revoked' };
  }

  @Delete('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all sessions except current' })
  async revokeAllSessions(
    @CurrentUser('id') userId: string,
    @CurrentUser('sessionId') currentSessionId: string,
  ) {
    await this.sessionsService.revokeAllSessionsExcept(
      userId,
      currentSessionId,
    );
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
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
  }

  private clearRefreshCookie(res: express.Response) {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'strict',
      path: '/api/v1/auth',
    });
  }
}
