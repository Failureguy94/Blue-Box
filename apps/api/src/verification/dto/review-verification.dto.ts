import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class ReviewVerificationDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({
    example:
      'The gesture is not visible. Please retake with your hand in frame.',
    description: 'Required when rejecting; shown to the user.',
  })
  @ValidateIf((o: ReviewVerificationDto) => o.decision === 'REJECT')
  @IsString()
  @MinLength(5)
  @MaxLength(280)
  reason?: string;
}
