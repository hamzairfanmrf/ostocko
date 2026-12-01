import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { BillingProviderStatus } from '@db';

/**
 * Provider updates are metadata-only. Credentials are managed via environment
 * variables (PADDLE_SANDBOX_* / PADDLE_PRODUCTION_*) — never through the API.
 */
export class UpdateProviderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ description: 'Short description of the provider' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: BillingProviderStatus })
  @IsOptional()
  @IsEnum(BillingProviderStatus)
  status?: BillingProviderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional({ description: 'Provider key (e.g. paddle)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  providerKey?: string;

  @ApiPropertyOptional({ enum: ['sandbox', 'production'] })
  @IsOptional()
  @IsIn(['sandbox', 'production'])
  environment?: 'sandbox' | 'production';
}
