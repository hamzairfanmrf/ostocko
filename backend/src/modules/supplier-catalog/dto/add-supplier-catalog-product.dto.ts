import {
  IsString,
  IsNumber,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsDateString,
  MaxLength,
  IsNotEmpty,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotPastExpiryDate } from '../../../common/decorators/is-not-past-expiry-date.decorator';

export class AddSupplierCatalogProductDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(500)
  productName: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
  @ApiProperty() @IsNumber() @Min(0.01) @Max(99_999_999.99) unitPrice: number;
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
  @ApiPropertyOptional({ description: 'URL to product image' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;
}
