import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies';
import { JwtAuthGuard } from './guards';

/**
 * Phase 1: email/password only. GoogleStrategy stays in strategies/ but is not
 * registered, so GOOGLE_* config is not required to boot. Refresh tokens live
 * in the refresh_tokens table, so this module no longer depends on
 * SessionsModule (Redis) or MailModule.
 */
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({}), // Secrets are passed per-sign in AuthService
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,

    // Register JwtAuthGuard globally — all routes are protected by default.
    // Use @Public() decorator to make specific routes accessible without auth.
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
