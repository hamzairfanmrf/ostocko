import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCheckoutDto {
  @ApiProperty({ description: 'Active plan id for the organization type' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  planId: string;

  @ApiProperty({ description: 'Active price id belonging to the plan' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  priceId: string;

  @ApiPropertyOptional({
    description:
      'When true, applies the plan trial to the checkout (free trial period). Defaults to false.',
  })
  @IsOptional()
  @IsBoolean()
  applyTrial?: boolean;

  @ApiPropertyOptional({
    description:
      'Full success redirect URL. Defaults to the app billing checkout success page.',
  })
  @IsOptional()
  @IsUrl({ require_tld: false })
  successUrl?: string;

  @ApiPropertyOptional({
    description:
      'Full cancel redirect URL. Defaults to the app billing checkout cancel page.',
  })
  @IsOptional()
  @IsUrl({ require_tld: false })
  cancelUrl?: string;
}
