import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PlanPriceStatus } from '@db';
import { BILLING_CURRENCIES, BILLING_INTERVALS } from '../billing.constants';

export class CreatePlanPriceDto {
  @ApiProperty({ description: 'BillingProvider id this price maps to' })
  @IsString()
  providerId: string;

  @ApiProperty({
    description: `Currency code: ${BILLING_CURRENCIES.join(', ')}`,
  })
  @IsIn(BILLING_CURRENCIES, {
    message: `currency must be one of: ${BILLING_CURRENCIES.join(', ')}`,
  })
  currency: string;

  @ApiProperty({
    description: 'Amount in minor units (e.g. cents). Never a float.',
  })
  @IsInt()
  @Min(0)
  amount: number;

  @ApiProperty({
    enum: BILLING_INTERVALS,
    description: 'Billing interval: month or year',
  })
  @IsIn(BILLING_INTERVALS, {
    message: `billingInterval must be one of: ${BILLING_INTERVALS.join(', ')}`,
  })
  billingInterval: (typeof BILLING_INTERVALS)[number];

  @ApiPropertyOptional({
    description: 'Always 1 — every-N intervals are not supported',
    deprecated: true,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  billingIntervalCount?: number = 1;

  @ApiPropertyOptional({ enum: PlanPriceStatus })
  @IsOptional()
  @IsEnum(PlanPriceStatus)
  status?: PlanPriceStatus;
}
