import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** Body for review actions where the reason is optional. */
export class OptionalVerificationReasonDto {
  @ApiPropertyOptional({
    example: 'Incomplete document — please re-upload the licence',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
