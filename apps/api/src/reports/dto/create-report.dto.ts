import { IsEnum, IsString, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum ReportReasonDto {
  HARASSMENT = 'HARASSMENT',
  IDENTITY_PRESSURE = 'IDENTITY_PRESSURE',
  SPAM = 'SPAM',
  INAPPROPRIATE_BIO = 'INAPPROPRIATE_BIO',
  OTHER = 'OTHER',
}

export class CreateReportDto {
  @ApiProperty({ description: 'Pact through which the reported user is known' })
  @IsString()
  pactId!: string;

  @ApiProperty({ enum: ReportReasonDto })
  @IsEnum(ReportReasonDto)
  reason!: ReportReasonDto;

  @ApiPropertyOptional({ example: 'Kept pressuring me to reveal identity.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}
