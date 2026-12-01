import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

/** Admin renewal of a MANUAL subscription's billing period. */
export class RenewSubscriptionDto {
  @ApiPropertyOptional({
    description:
      'New period end date (ISO). Defaults to the current period end advanced by the subscription billing interval.',
  })
  @IsOptional()
  @IsDateString()
  periodEnd?: string;

  @ApiPropertyOptional({
    description: 'Reason/note for the renewal (audit trail).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
