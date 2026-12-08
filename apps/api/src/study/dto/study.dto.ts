import {
  IsInt,
  Min,
  Max,
  IsOptional,
  ValidateBy,
  ValidationOptions,
} from 'class-validator';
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
