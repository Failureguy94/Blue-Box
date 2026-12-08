import { Module } from '@nestjs/common';
import { StudyController } from './study.controller';
import { StudyService } from './study.service';
import { ReliabilityService } from './reliability.service';
import { PlanService } from './plan.service';

@Module({
  controllers: [StudyController],
  providers: [StudyService, ReliabilityService, PlanService],
  exports: [StudyService, ReliabilityService, PlanService],
})
export class StudyModule {}
