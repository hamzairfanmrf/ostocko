import {
  IsString,
  IsNumber,
  IsOptional,
  IsInt,
  IsBoolean,
  IsNotEmpty,
  Min,
  Max,
  MinLength,
  IsDateString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsValidProductName } from '../../../common/decorators/is-valid-product-name.decorator';
import { IsNotPastExpiryDate } from '../../../common/decorators/is-not-past-expiry-date.decorator';

export class CreateSupplierProductDto {
  @ApiProperty({ description: 'Product name' })
  @IsString({ message: 'Product name is required' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsNotEmpty({ message: 'Product name is required' })
  @MinLength(2, { message: 'Product name must be at least 2 characters' })
  @MaxLength(500, { message: 'Product name must be at most 500 characters' })
  @IsValidProductName()
  productName: string;

  @ApiPropertyOptional({ description: 'Product description' })
  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: 'Description must be at most 2000 characters' })
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({}, { message: 'Unit price must be a number' })
  @Min(0.01, { message: 'Unit price must be at least 0.01' })
  @Max(99999999.99, { message: 'Unit price cannot exceed 99,999,999.99' })
  unitPrice?: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  @ApiPropertyOptional()
  currency?: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ description: 'Optional catalog to link product to' })
  catalogId?: string;

  @IsOptional()
  @IsNumber({}, { message: 'Discount must be a number' })
  @Min(0, { message: 'Discount cannot be negative' })
  @Max(100, { message: 'Discount cannot exceed 100%' })
  @ApiPropertyOptional()
  discountPercent?: number;

  @IsOptional()
  @IsInt({ message: 'Quantity must be a whole number' })
  @Min(0, { message: 'Quantity cannot be negative' })
  @Max(2147483647, { message: 'Quantity cannot exceed 2,147,483,647' })
  @ApiPropertyOptional()
  quantity?: number;

  @IsOptional()
  @IsInt({ message: 'Promo quantity must be a whole number' })
  @Min(0, { message: 'Promo quantity cannot be negative' })
  @Max(2147483647, { message: 'Promo quantity cannot exceed 2,147,483,647' })
  @ApiPropertyOptional()
  promoQuantity?: number;

  @IsOptional()
  @IsInt({ message: 'Free quantity must be a whole number' })
  @Min(0, { message: 'Free quantity cannot be negative' })
  @Max(2147483647, { message: 'Free quantity cannot exceed 2,147,483,647' })
  @ApiPropertyOptional()
  freeQuantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @ApiPropertyOptional()
  manufacturer?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Expiry date must be a valid date' })
  @IsNotPastExpiryDate()
  @ApiPropertyOptional()
  expiryDate?: string;

  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({ description: 'Visible to pharmacies (default true)' })
  isActive?: boolean;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  @ApiPropertyOptional({
    description: 'List this product as a short-dated / clearance deal',
  })
  isClearance?: boolean;

  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @Type(() => Number)
  @IsNumber({}, { message: 'Clearance price must be a number' })
  @Min(0.01, { message: 'Clearance price must be at least 0.01' })
  @Max(99999999.99)
  @ApiPropertyOptional({
    description: 'Final unit price of the clearance deal',
  })
  clearancePrice?: number | null;

  @ApiPropertyOptional({ description: 'URL to product image' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;
}
