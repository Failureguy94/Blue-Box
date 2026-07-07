import { IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty({ example: 'abc123def456...' })
  @IsString()
  token!: string;

  @ApiProperty({ example: 'NewSecureP@ss456' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}
