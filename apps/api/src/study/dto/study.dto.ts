import {
  IsInt,
  Min,
  Max,
  IsOptional,
  ValidateBy,
  ValidationOptions,
  IsString,
  MaxLength,
  IsEnum,
  IsArray,
  ArrayMaxSize,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { isCalendarDate } from '../../common/utils/date.util.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartSessionDto {
  @ApiProperty({ example: 50, minimum: 5, maximum: 480 })
  @IsInt()
  @Min(5)
  @Max(480)
  plannedMinutes!: number;
}

export class CompleteSessionDto {
  @ApiPropertyOptional({
    example: 50,
    description:
      'Minutes actually studied. Defaults to elapsed time, capped at planned.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(480)
  completedMinutes?: number;
}

/** A real calendar date as YYYY-MM-DD. */
function IsCalendarDate(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isCalendarDate',
      validator: {
        validate: (value) => isCalendarDate(value),
        defaultMessage: () => 'date must be a real date as YYYY-MM-DD',
      },
    },
    options,
  );
}

export class RestDayDto {
  @ApiProperty({
    example: '2026-12-14',
    description: "A future date in the user's own time zone",
  })
  @IsCalendarDate()
  date!: string;
}

export enum PlanTaskKindDto {
  CHAPTERS = 'CHAPTERS',
  QUESTIONS = 'QUESTIONS',
  PAGES = 'PAGES',
  LECTURES = 'LECTURES',
  MOCK_TEST = 'MOCK_TEST',
  REVISION = 'REVISION',
}

export class PlanTaskDto {
  @ApiProperty({ example: 'Thermodynamics', maxLength: 30 })
  @IsString()
  @MaxLength(30)
  subject!: string;

  @ApiProperty({ enum: PlanTaskKindDto })
  @IsEnum(PlanTaskKindDto)
  kind!: PlanTaskKindDto;

  @ApiProperty({ example: 30, minimum: 1, maximum: 500 })
  @IsInt()
  @Min(1)
  @Max(500)
  quantity!: number;
}

export class SetPlanDto {
  @ApiProperty({ type: [PlanTaskDto], maxItems: 3 })
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => PlanTaskDto)
  tasks!: PlanTaskDto[];
}

export class PlanTaskDoneDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  done?: boolean;
}
