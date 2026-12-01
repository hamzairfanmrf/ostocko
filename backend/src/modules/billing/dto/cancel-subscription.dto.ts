import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CancelSubscriptionDto {
  @ApiPropertyOptional({
    description:
      'When the cancellation applies. "immediately" ends the subscription now; "next_billing_period" keeps it active until the current period ends. Defaults to "next_billing_period".',
    enum: ['immediately', 'next_billing_period'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['immediately', 'next_billing_period'])
  effectiveFrom?: 'immediately' | 'next_billing_period';

  @ApiPropertyOptional({ description: 'Optional cancellation reason' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
