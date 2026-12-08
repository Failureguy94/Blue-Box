import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Res,
} from '@nestjs/common';
import * as express from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PactsService } from './pacts.service.js';
import {
  SendReactionDto,
  RevealConsentDto,
  EndPactDto,
  WeeklyReviewDecisionBodyDto,
} from './dto/pact.dto.js';
import { WeeklyReviewService } from './weekly-review.service.js';
import { CurrentUser } from '../auth/decorators/index.js';
import { VerificationService } from '../verification/verification.service.js';
import { sendPhoto } from '../verification/verification.controller.js';

@ApiTags('Pacts')
@ApiBearerAuth()
@Controller('pacts')
export class PactsController {
  constructor(
    private readonly pactsService: PactsService,
    private readonly verification: VerificationService,
    private readonly weeklyReviews: WeeklyReviewService,
  ) {}

  @Get(':id/partner-photo')
  @ApiOperation({
    summary: "Partner's verified selfie, available only after mutual reveal",
  })
  async getPartnerPhoto(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
    @Res() res: express.Response,
  ) {
    const photo = await this.verification.getRevealedPartnerPhoto(
      userId,
      pactId,
    );
    if (!photo) {
      throw new NotFoundException('Your partner has no verified photo');
    }
    sendPhoto(res, photo);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get my active pact with partner view' })
  getActivePact(@CurrentUser('id') userId: string) {
    return this.pactsService.getActivePact(userId);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get my ended pacts' })
  getPactHistory(@CurrentUser('id') userId: string) {
    return this.pactsService.getPactHistory(userId);
  }

  @Get(':id/events')
  @ApiOperation({ summary: 'Get pact activity feed' })
  getPactEvents(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
    @Query('limit') limit?: string,
  ) {
    return this.pactsService.getPactEvents(
      userId,
      pactId,
      limit ? parseInt(limit, 10) : undefined,
    );
  }

  @Post(':id/reactions')
  @ApiOperation({ summary: 'Send a predefined reaction to partner' })
  sendReaction(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
    @Body() dto: SendReactionDto,
  ) {
    return this.pactsService.sendReaction(userId, pactId, dto);
  }

  @Get(':id/weekly-review')
  @ApiOperation({ summary: 'How the last pact week went, and your decision' })
  getWeeklyReview(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
  ) {
    return this.weeklyReviews.getReview(userId, pactId);
  }

  @Post(':id/weekly-review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Continue or end after a pact week' })
  decideWeeklyReview(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
    @Body() dto: WeeklyReviewDecisionBodyDto,
  ) {
    return this.weeklyReviews.decide(
      userId,
      pactId,
      dto.weekIndex,
      dto.decision,
      dto.reason,
    );
  }

  @Post(':id/block')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Block this pact partner (ends a live pact; never matched again)',
  })
  block(@CurrentUser('id') userId: string, @Param('id') pactId: string) {
    return this.pactsService.blockPartner(userId, pactId);
  }

  @Post(':id/nudge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Nudge a partner who has not checked in today (once a day)',
  })
  nudge(@CurrentUser('id') userId: string, @Param('id') pactId: string) {
    return this.pactsService.nudgePartner(userId, pactId);
  }

  @Get(':id/reactions')
  @ApiOperation({ summary: 'Get pact reactions' })
  getReactions(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
    @Query('limit') limit?: string,
  ) {
    return this.pactsService.getReactions(
      userId,
      pactId,
      limit ? parseInt(limit, 10) : undefined,
    );
  }

  @Post(':id/reveal-consent')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Privately set identity reveal consent' })
  setRevealConsent(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
    @Body() dto: RevealConsentDto,
  ) {
    return this.pactsService.setRevealConsent(userId, pactId, dto);
  }

  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Leave / end the pact' })
  endPact(
    @CurrentUser('id') userId: string,
    @Param('id') pactId: string,
    @Body() dto: EndPactDto,
  ) {
    return this.pactsService.endPact(userId, pactId, dto?.reason);
  }
}
