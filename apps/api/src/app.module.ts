import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { MatchingModule } from './matching/matching.module';
import { PactsModule } from './pacts/pacts.module';
import { SessionsModule } from './sessions/sessions.module';
import { StudyModule } from './study/study.module';
import { ReportsModule } from './reports/reports.module';
import { WebsocketModule } from './websocket/websocket.module';
import { PrismaModule } from './prisma/prisma.module';
import { envValidationSchema } from './config/env.validation';
// MailModule and TurnstileModule are Phase 2+. Their services call
// ConfigService.getOrThrow() in their constructors, so registering them here
// would make RESEND_API_KEY / TURNSTILE_SECRET_KEY boot-critical again.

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
    AuthModule,
    UsersModule,
    MatchingModule,
    PactsModule,
    SessionsModule,
    StudyModule,
    ReportsModule,
    WebsocketModule,
    PrismaModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
