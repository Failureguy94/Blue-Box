import { Module } from '@nestjs/common';
import { StudyModule } from '../study/study.module.js';
import { CloseOutService } from './close-out.service.js';
import { JobsController } from './jobs.controller.js';

@Module({
  imports: [StudyModule],
  controllers: [JobsController],
  providers: [CloseOutService],
})
export class JobsModule {}
