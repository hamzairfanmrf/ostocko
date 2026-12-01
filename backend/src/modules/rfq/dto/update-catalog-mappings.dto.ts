import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SingleMappingDto {
  @IsString()
  @ApiProperty({ description: 'RFQ item ID' })
  rfqItemId!: string;

  @IsString()
  @ApiProperty({ description: 'Catalog product ID' })
  catalogProductId!: string;

  @IsString()
  @ApiProperty({ description: 'Catalog product name' })
  productName!: string;

  @IsNumber()
  @ApiProperty({ description: 'Unit price' })
  unitPrice!: number;

  @IsOptional()
  @IsNumber()
  @ApiProperty({ description: 'Discount percent', required: false })
  discountPercent?: number;

  @IsOptional()
  @IsNumber()
  @ApiProperty({ description: 'Quantity', required: false })
  quantity?: number;

  @IsOptional()
  @IsNumber()
  @ApiProperty({ description: 'Promo quantity', required: false })
  promoQuantity?: number;

  @IsOptional()
  @IsNumber()
  @ApiProperty({ description: 'Free quantity', required: false })
  freeQuantity?: number;

  @IsOptional()
  @IsString()
  @ApiProperty({ description: 'Manufacturer', required: false })
  manufacturer?: string;
}

export class UpdateCatalogMappingsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => SingleMappingDto)
  @ApiProperty({ description: 'Catalog mappings', type: [SingleMappingDto] })
  mappings!: SingleMappingDto[];
}
