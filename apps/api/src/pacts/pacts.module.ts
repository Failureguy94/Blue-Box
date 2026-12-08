import { Module } from '@nestjs/common';
import { PactsController } from './pacts.controller';
import { PactsService } from './pacts.service';
import { WeeklyReviewService } from './weekly-review.service';
import { UsersModule } from '../users/users.module';
import { VerificationModule } from '../verification/verification.module';

@Module({
  imports: [UsersModule, VerificationModule],
  controllers: [PactsController],
  providers: [PactsService, WeeklyReviewService],
  exports: [PactsService, WeeklyReviewService],
})
export class PactsModule {}
