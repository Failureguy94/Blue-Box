import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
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
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 10,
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
  providers: [AppService],
})
export class AppModule {}
