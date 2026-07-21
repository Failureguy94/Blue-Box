import {
  Controller,
  Get,
  Post,
  Delete,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MatchingService } from './matching.service.js';
import { CurrentUser } from '../auth/decorators/index.js';

@ApiTags('Matching')
@ApiBearerAuth()
@Controller('matching')
export class MatchingController {
  constructor(private readonly matchingService: MatchingService) {}

  @Post('queue')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Join the matching queue' })
  joinQueue(@CurrentUser('id') userId: string) {
    return this.matchingService.joinQueue(userId);
  }

  @Delete('queue')
  @ApiOperation({ summary: 'Leave the matching queue' })
  leaveQueue(@CurrentUser('id') userId: string) {
    return this.matchingService.leaveQueue(userId);
  }

  @Get('queue/status')
  @ApiOperation({ summary: 'Get my queue status (also retries matching)' })
  getQueueStatus(@CurrentUser('id') userId: string) {
    return this.matchingService.getQueueStatus(userId);
  }
}
