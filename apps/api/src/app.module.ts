import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { MatchingModule } from './matching/matching.module';
import { PactsModule } from './pacts/pacts.module';
import { StudyModule } from './study/study.module';
import { ReportsModule } from './reports/reports.module';
import { WebsocketModule } from './websocket/websocket.module';
import { PrismaModule } from './prisma/prisma.module';
import { VerificationModule } from './verification/verification.module';
import { JobsModule } from './jobs/jobs.module';
import { MailModule } from './mail/mail.module';
import { envValidationSchema } from './config/env.validation';
// MailModule is global and optional: without RESEND_API_KEY / EMAIL_FROM it
// skips every send instead of failing boot. TurnstileModule is Phase 2+: its
// service calls ConfigService.getOrThrow() in its constructor, so registering
// it here would make TURNSTILE_SECRET_KEY boot-critical again.
// SessionsModule (Redis) is likewise unregistered: nothing consumes it since
// refresh tokens moved to Postgres, and registering it opens a Redis
// connection that logs errors whenever Redis is not running.

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validationSchema: envValidationSchema,
    }),
    // Per-IP default for every route. Auth endpoints tighten this with
    // @Throttle(). The dashboard alone fires ~6 requests per load, so the
    // default must leave room for normal navigation.
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 120,
      },
    ]),
    // Daily close-out and other scheduled jobs (see src/jobs).
    ScheduleModule.forRoot(),
    AuthModule,
    UsersModule,
    MatchingModule,
    PactsModule,
    StudyModule,
    ReportsModule,
    WebsocketModule,
    PrismaModule,
    VerificationModule,
    JobsModule,
    MailModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
