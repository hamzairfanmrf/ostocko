import { ApiPropertyOptional } from '@nestjs/swagger';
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

export class UpdatePlanPriceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  providerId?: string;

  @ApiPropertyOptional({
    description: `Currency code: ${BILLING_CURRENCIES.join(', ')}`,
  })
  @IsOptional()
  @IsIn(BILLING_CURRENCIES, {
    message: `currency must be one of: ${BILLING_CURRENCIES.join(', ')}`,
  })
  currency?: string;

  @ApiPropertyOptional({
    description: 'Amount in minor units (e.g. cents). Never a float.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional({ enum: BILLING_INTERVALS })
  @IsOptional()
  @IsIn(BILLING_INTERVALS, {
    message: `billingInterval must be one of: ${BILLING_INTERVALS.join(', ')}`,
  })
  billingInterval?: (typeof BILLING_INTERVALS)[number];

  @ApiPropertyOptional({
    deprecated: true,
    description: 'Always 1 — ignored if provided',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  billingIntervalCount?: number;

  @ApiPropertyOptional({ enum: PlanPriceStatus })
  @IsOptional()
  @IsEnum(PlanPriceStatus)
  status?: PlanPriceStatus;
}
