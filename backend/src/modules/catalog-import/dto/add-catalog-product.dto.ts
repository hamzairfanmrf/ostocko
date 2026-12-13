import {
  IsString,
  IsNumber,
  IsOptional,
  IsInt,
  IsNotEmpty,
  Min,
  MinLength,
  Max,
  IsDateString,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsValidProductName } from '../../../common/decorators/is-valid-product-name.decorator';
import { IsNotPastExpiryDate } from '../../../common/decorators/is-not-past-expiry-date.decorator';

export class AddCatalogProductDto {
  @ApiProperty()
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsNotEmpty({ message: 'Product name is required' })
  @MinLength(2, { message: 'Product name must be at least 2 characters' })
  @MaxLength(500)
  @IsValidProductName()
  productName: string;

  @ApiPropertyOptional({ description: 'Product description' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @ApiPropertyOptional({ description: 'Product image URL' })
  imageUrl?: string;

  @ApiPropertyOptional({
    description: 'Unit price. Optional: many listings state only the UG rate.',
  })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(99_999_999.99)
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
