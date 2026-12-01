import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Shared body for admin review actions that require a reason. */
export class VerificationReasonDto {
  @ApiProperty({
    example: 'Incomplete document — please re-upload the licence',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason!: string;
}
