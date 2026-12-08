import { Module } from '@nestjs/common';
import { StudyModule } from '../study/study.module.js';
import { PactsModule } from '../pacts/pacts.module.js';
import { CloseOutService } from './close-out.service.js';
import { JobsController } from './jobs.controller.js';
import { ReminderService } from './reminder.service.js';
import { WeeklySummaryService } from './weekly-summary.service.js';

@Module({
  imports: [StudyModule, PactsModule],
  controllers: [JobsController],
  providers: [CloseOutService, ReminderService, WeeklySummaryService],
})
export class JobsModule {}
