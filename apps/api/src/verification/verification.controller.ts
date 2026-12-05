import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import * as express from 'express';
import { CurrentUser, Roles } from '../auth/decorators/index.js';
import { RolesGuard } from '../auth/guards/index.js';
import { ReviewVerificationDto } from './dto/review-verification.dto.js';
import { VerificationService } from './verification.service.js';

/** Photos are faces: never let a browser or proxy cache them. */
export function sendPhoto(res: express.Response, photo: Buffer) {
  res.set({
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'no-store',
    'Content-Length': String(photo.length),
  });
  res.send(photo);
}

@ApiTags('Verification')
@ApiBearerAuth()
@Controller('verification')
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  @Get('me')
  @ApiOperation({ summary: 'My identity verification status' })
  getMyStatus(@CurrentUser('id') userId: string) {
    return this.verification.getMyStatus(userId);
  }

  @Post('challenge')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Get a random gesture to show in the selfie' })
  issueChallenge(@CurrentUser('id') userId: string) {
    return this.verification.issueChallenge(userId);
  }

  @Post('selfie')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiConsumes('image/jpeg')
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiOperation({ summary: 'Submit the live selfie for review' })
  submitSelfie(@CurrentUser('id') userId: string, @Req() req: express.Request) {
    return this.verification.submitSelfie(userId, req.body);
  }

  // ─── Moderator review ───────────────────────────────────

  @Get('review')
  @UseGuards(RolesGuard)
  @Roles('MODERATOR', 'ADMIN')
  @ApiOperation({ summary: 'Selfies awaiting review (moderators)' })
  listPending() {
    return this.verification.listPending();
  }

  @Get('review/:id/photo')
  @UseGuards(RolesGuard)
  @Roles('MODERATOR', 'ADMIN')
  @ApiOperation({ summary: 'A pending selfie (moderators)' })
  async getPhotoForReview(
    @Param('id') id: string,
    @Res() res: express.Response,
  ) {
    sendPhoto(res, await this.verification.getPhotoForReview(id));
  }

  @Post('review/:id')
  @UseGuards(RolesGuard)
  @Roles('MODERATOR', 'ADMIN')
  @ApiOperation({ summary: 'Approve or reject a selfie (moderators)' })
  review(
    @CurrentUser('id') reviewerId: string,
    @Param('id') id: string,
    @Body() dto: ReviewVerificationDto,
  ) {
    return this.verification.review(reviewerId, id, dto.decision, dto.reason);
  }
}
