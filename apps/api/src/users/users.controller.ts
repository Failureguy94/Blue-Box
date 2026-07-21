import { Controller, Get, Post, Patch, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service.js';
import { CreateProfileDto, UpdateProfileDto } from './dto/index.js';
import { CurrentUser } from '../auth/decorators/index.js';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('me/profile')
  @ApiOperation({ summary: 'Create anonymous profile (onboarding)' })
  createProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateProfileDto,
  ) {
    return this.usersService.createProfile(userId, dto);
  }

  @Get('me/profile')
  @ApiOperation({ summary: 'Get my anonymous profile' })
  getProfile(@CurrentUser('id') userId: string) {
    return this.usersService.getProfile(userId);
  }

  @Patch('me/profile')
  @ApiOperation({ summary: 'Update my anonymous profile' })
  updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(userId, dto);
  }

  @Get('me/stats')
  @ApiOperation({ summary: 'Get my accountability stats' })
  getStats(@CurrentUser('id') userId: string) {
    return this.usersService.getStats(userId);
  }
}
