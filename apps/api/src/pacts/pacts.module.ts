import { Module } from '@nestjs/common';
import { PactsController } from './pacts.controller';
import { PactsService } from './pacts.service';
import { UsersModule } from '../users/users.module';
import { VerificationModule } from '../verification/verification.module';

@Module({
  imports: [UsersModule, VerificationModule],
  controllers: [PactsController],
  providers: [PactsService],
  exports: [PactsService],
})
export class PactsModule {}
