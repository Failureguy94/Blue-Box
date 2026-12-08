import {
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/index.js';
import { RolesGuard } from '../auth/guards/index.js';
import { CloseOutService } from './close-out.service.js';
import { ReminderService } from './reminder.service.js';
import { WeeklySummaryService } from './weekly-summary.service.js';

/** Run a scheduled job on demand (admins), for operations and testing. */
@ApiTags('jobs')
@ApiBearerAuth()
@Controller('jobs')
export class JobsController {
  constructor(
    private readonly closeOut: CloseOutService,
    private readonly reminders: ReminderService,
    private readonly weeklySummary: WeeklySummaryService,
  ) {}

  @Post(':name/run')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Run a scheduled job now (admins)' })
  run(@Param('name') name: string) {
    switch (name) {
      case 'close-out':
        return this.closeOut.run();
      case 'reminders':
        return this.reminders.run();
      case 'weekly-summary':
        return this.weeklySummary.run();
      default:
        throw new NotFoundException(`Unknown job: ${name}`);
    }
  }
}
