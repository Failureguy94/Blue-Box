import { IsEnum, IsBoolean, IsOptional, IsInt, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Predefined reactions — the only allowed partner communication in MVP. */
export enum ReactionTypeDto {
  NICE_WORK = 'NICE_WORK',
  KEEP_GOING = 'KEEP_GOING',
  I_STUDIED_TODAY = 'I_STUDIED_TODAY',
  SEE_YOU_TOMORROW = 'SEE_YOU_TOMORROW',
  YOU_GOT_THIS = 'YOU_GOT_THIS',
  PROUD_OF_YOU = 'PROUD_OF_YOU',
}

export class SendReactionDto {
  @ApiProperty({ enum: ReactionTypeDto })
  @IsEnum(ReactionTypeDto)
  type!: ReactionTypeDto;
}

export class RevealConsentDto {
  @ApiProperty({ description: 'true = consent to reveal, false = decline' })
  @IsBoolean()
  consent!: boolean;
}

/** Why a user is leaving. Kept private: the partner is never told. */
export enum EndPactReasonDto {
  DONE_STUDYING = 'DONE_STUDYING',
  NOT_A_FIT = 'NOT_A_FIT',
  SCHEDULE_CHANGED = 'SCHEDULE_CHANGED',
  SAFETY = 'SAFETY',
  OTHER = 'OTHER',
}

export class EndPactDto {
  @ApiPropertyOptional({ enum: EndPactReasonDto })
  @IsOptional()
  @IsEnum(EndPactReasonDto)
  reason?: EndPactReasonDto;
}

export enum WeeklyReviewDecisionDto {
  CONTINUE = 'CONTINUE',
  END = 'END',
}

export class WeeklyReviewDecisionBodyDto {
  @ApiProperty({ example: 1, description: 'The week being reviewed (from 1)' })
  @IsInt()
  @Min(1)
  weekIndex!: number;

  @ApiProperty({ enum: WeeklyReviewDecisionDto })
  @IsEnum(WeeklyReviewDecisionDto)
  decision!: WeeklyReviewDecisionDto;

  @ApiPropertyOptional({
    enum: EndPactReasonDto,
    description: 'Only used with END; defaults to NOT_A_FIT',
  })
  @IsOptional()
  @IsEnum(EndPactReasonDto)
  reason?: EndPactReasonDto;
}
