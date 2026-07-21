import { Module } from '@nestjs/common';
import { StudyController } from './study.controller';
import { StudyService } from './study.service';
import { ReliabilityService } from './reliability.service';

@Module({
  controllers: [StudyController],
  providers: [StudyService, ReliabilityService],
  exports: [StudyService, ReliabilityService],
})
export class StudyModule {}
