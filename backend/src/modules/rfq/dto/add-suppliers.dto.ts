import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

class AddSupplierMappingItemDto {
  @IsInt()
  @Min(0)
  itemIndex: number;

  @IsString()
  catalogProductId: string;

  @IsString()
  productName: string;

  @IsNumber()
  unitPrice: number;

  @IsOptional()
  @IsNumber()
  discountPercent?: number;

  @IsOptional()
  @IsInt()
  quantity?: number;

  @IsOptional()
  @IsInt()
  promoQuantity?: number;

  @IsOptional()
  @IsInt()
  freeQuantity?: number;

  @IsOptional()
  @IsString()
  manufacturer?: string;
}

class AddSupplierMappingDto {
  @IsString()
  externalSupplierId: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddSupplierMappingItemDto)
  mappedItems: AddSupplierMappingItemDto[];
}

export class AddSuppliersDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supplierIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  externalSupplierIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddSupplierMappingDto)
  supplierMappings?: AddSupplierMappingDto[];
}
