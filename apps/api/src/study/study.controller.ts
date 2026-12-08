import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Delete,
  Put,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { StudyService } from './study.service.js';
import {
  StartSessionDto,
  CompleteSessionDto,
  RestDayDto,
  SetPlanDto,
  PlanTaskDoneDto,
} from './dto/study.dto.js';
import { PlanService } from './plan.service.js';
import { ParseDatePipe } from '../common/pipes/parse-date.pipe.js';
import { CurrentUser } from '../auth/decorators/index.js';

@ApiTags('Study')
@ApiBearerAuth()
@Controller('study')
export class StudyController {
  constructor(
    private readonly studyService: StudyService,
    private readonly plans: PlanService,
  ) {}

  // ─── Sessions ───────────────────────────────────────────

  @Post('sessions')
  @ApiOperation({ summary: 'Start a focus session' })
  startSession(
    @CurrentUser('id') userId: string,
    @Body() dto: StartSessionDto,
  ) {
    return this.studyService.startSession(userId, dto);
  }

  @Get('sessions/active')
  @ApiOperation({ summary: 'Get my active session, if any' })
  getActiveSession(@CurrentUser('id') userId: string) {
    return this.studyService.getActiveSession(userId);
  }

  @Post('sessions/:id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete a focus session' })
  completeSession(
    @CurrentUser('id') userId: string,
    @Param('id') sessionId: string,
    @Body() dto: CompleteSessionDto,
  ) {
    return this.studyService.completeSession(userId, sessionId, dto);
  }

  @Post('sessions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a focus session' })
  cancelSession(
    @CurrentUser('id') userId: string,
    @Param('id') sessionId: string,
  ) {
    return this.studyService.cancelSession(userId, sessionId);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Get session history' })
  getSessionHistory(
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.studyService.getSessionHistory(
      userId,
      limit ? parseInt(limit, 10) : undefined,
    );
  }

  // ─── Check-Ins ──────────────────────────────────────────

  @Get('check-in/today')
  @ApiOperation({ summary: "Get today's check-in status" })
  getTodayCheckIn(@CurrentUser('id') userId: string) {
    return this.studyService.getTodayCheckIn(userId);
  }

  @Post('check-in')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Complete today's check-in" })
  completeCheckIn(@CurrentUser('id') userId: string) {
    return this.studyService.completeCheckIn(userId);
  }

  // ─── Today's Plan ───────────────────────────────────────

  @Get('plan/today')
  @ApiOperation({ summary: "Today's plan (up to 3 tasks)" })
  getPlan(@CurrentUser('id') userId: string) {
    return this.plans.getToday(userId);
  }

  @Put('plan/today')
  @ApiOperation({ summary: "Replace today's plan (before check-in)" })
  setPlan(@CurrentUser('id') userId: string, @Body() dto: SetPlanDto) {
    return this.plans.setToday(userId, dto.tasks);
  }

  @Post('plan/today/:taskId/done')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tick (or untick with done=false) a task' })
  setPlanTaskDone(
    @CurrentUser('id') userId: string,
    @Param('taskId') taskId: string,
    @Body() dto: PlanTaskDoneDto,
  ) {
    return this.plans.setDone(userId, taskId, dto?.done ?? true);
  }

  // ─── Rest Days ──────────────────────────────────────────

  @Get('rest-days')
  @ApiOperation({ summary: 'Upcoming rest days and how many are left' })
  getRestDays(@CurrentUser('id') userId: string) {
    return this.studyService.getRestDays(userId);
  }

  @Post('rest-days')
  @ApiOperation({ summary: 'Plan a rest day (by the end of the day before)' })
  declareRestDay(@CurrentUser('id') userId: string, @Body() dto: RestDayDto) {
    return this.studyService.declareRestDay(userId, dto.date);
  }

  @Delete('rest-days/:date')
  @ApiOperation({ summary: 'Cancel a future rest day' })
  cancelRestDay(
    @CurrentUser('id') userId: string,
    @Param('date', new ParseDatePipe()) date: string,
  ) {
    return this.studyService.cancelRestDay(userId, date);
  }

  @Get('check-in/history')
  @ApiOperation({ summary: 'Get check-in history' })
  getCheckInHistory(
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.studyService.getCheckInHistory(
      userId,
      limit ? parseInt(limit, 10) : undefined,
    );
  }
}
