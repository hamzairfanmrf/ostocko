import {
  IsOptional,
  IsString,
  IsNumber,
  IsInt,
  Min,
  MinLength,
  Max,
  IsDateString,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsValidProductName } from '../../../common/decorators/is-valid-product-name.decorator';
import { IsNotPastExpiryDate } from '../../../common/decorators/is-not-past-expiry-date.decorator';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const CATALOG_CUID_RE = /^c[a-z0-9]{24}$/i;

export class UpdateCatalogProductDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Product name must be at least 2 characters' })
  @MaxLength(500)
  @IsValidProductName()
  @ApiPropertyOptional()
  productName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @ApiPropertyOptional()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @ApiPropertyOptional()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({
    description:
      'Move product to another catalog (searchable dropdown) — must belong to same pharmacy',
  })
  catalogId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(99_999_999.99)
  @ApiPropertyOptional()
  unitPrice?: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  @ApiPropertyOptional()
  currency?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  @ApiPropertyOptional()
  discountPercent?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  @ApiPropertyOptional()
  quantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  @ApiPropertyOptional()
  promoQuantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  @ApiPropertyOptional()
  freeQuantity?: number;

  @ApiPropertyOptional({
    description:
      'UG — free units per 100 paid (50 = buy 10, get 5 free). Sets the equivalent discount when no discount is given.',
  })
  @IsOptional()
  @IsNumber({}, { message: 'UG must be a number' })
  @Min(0, { message: 'UG cannot be negative' })
  @Max(1000, { message: 'UG cannot exceed 1000%' })
  ugPercent?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @ApiPropertyOptional()
  manufacturer?: string;

  @IsOptional()
  @IsDateString()
  @IsNotPastExpiryDate()
  @ApiPropertyOptional()
  expiryDate?: string;
}
