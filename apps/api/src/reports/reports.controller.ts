import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ReportsService } from './reports.service.js';
import { CreateReportDto, ReviewReportDto } from './dto/create-report.dto.js';
import { CurrentUser, Roles } from '../auth/decorators/index.js';
import { RolesGuard } from '../auth/guards/index.js';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @ApiOperation({ summary: 'Report my pact partner' })
  createReport(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateReportDto,
  ) {
    return this.reportsService.createReport(userId, dto);
  }

  @Get('mine')
  @ApiOperation({ summary: 'List reports I have filed' })
  getMyReports(@CurrentUser('id') userId: string) {
    return this.reportsService.getMyReports(userId);
  }

  // ─── Moderator review ───────────────────────────────────

  @Get('review')
  @UseGuards(RolesGuard)
  @Roles('MODERATOR', 'ADMIN')
  @ApiOperation({ summary: 'Open reports with context (moderators)' })
  listOpen() {
    return this.reportsService.listOpen();
  }

  @Post('review/:id')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles('MODERATOR', 'ADMIN')
  @ApiOperation({ summary: 'Act on a report (moderators)' })
  review(
    @CurrentUser('id') reviewerId: string,
    @Param('id') id: string,
    @Body() dto: ReviewReportDto,
  ) {
    return this.reportsService.review(reviewerId, id, dto.action);
  }
}
