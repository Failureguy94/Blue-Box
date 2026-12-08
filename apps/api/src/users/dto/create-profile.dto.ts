import {
  IsBoolean,
  IsInt,
  IsString,
  IsEnum,
  IsOptional,
  IsTimeZone,
  Min,
  Max,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsExamDate } from '../../common/validators/is-exam-date.js';

export enum GenderDto {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
}

export class CreateProfileDto {
  @ApiProperty({ example: 21, minimum: 18, maximum: 30 })
  @IsInt()
  @Min(18)
  @Max(30)
  age!: number;

  @ApiProperty({ enum: GenderDto })
  @IsEnum(GenderDto)
  gender!: GenderDto;

  // Must be a real IANA zone: an unknown zone silently degrades to UTC in
  // date.util, which shifts every check-in date and breaks matching scores.
  @ApiProperty({ example: 'Asia/Kolkata' })
  @IsString()
  @MaxLength(64)
  @IsTimeZone()
  timezone!: string;

  @ApiProperty({ example: 'JEE Advanced 2027' })
  @IsString()
  @MaxLength(100)
  studyGoal!: string;

  @ApiProperty({
    example: 540,
    description: 'Study window start, minutes from midnight local time',
  })
  @IsInt()
  @Min(0)
  @Max(1439)
  scheduleStartMinutes!: number;

  @ApiProperty({
    example: 1260,
    description:
      'Study window end, minutes from midnight local time. At or before the start means the window runs past midnight.',
  })
  @IsInt()
  @Min(0)
  @Max(1440)
  scheduleEndMinutes!: number;

  @ApiProperty({ example: 240, minimum: 15, maximum: 960 })
  @IsInt()
  @Min(15)
  @Max(960)
  dailyStudyTargetMinutes!: number;

  @ApiPropertyOptional({ example: 'Third attempt. This time it counts.' })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  bio?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Study reminder and nudge emails',
  })
  @IsOptional()
  @IsBoolean()
  emailReminders?: boolean;

  @ApiPropertyOptional({
    example: '2027-02-06',
    nullable: true,
    description:
      'Target exam date (YYYY-MM-DD), within 3 years. null clears it.',
  })
  @IsOptional()
  @IsExamDate()
  examDate?: string | null;
}
