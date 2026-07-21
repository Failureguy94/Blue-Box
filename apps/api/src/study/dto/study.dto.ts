import { IsInt, Min, Max, IsOptional } from 'class-validator';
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
