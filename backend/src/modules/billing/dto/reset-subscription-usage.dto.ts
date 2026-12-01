import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Admin reset of a subscription's usage counters. Effective usage for every
 * COUNT-limit feature of the subscription's plan restarts from zero — the
 * backend records the current live counts as baselines.
 */
export class ResetSubscriptionUsageDto {
  @ApiPropertyOptional({
    description: 'Reason/note for the reset (audit trail).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
