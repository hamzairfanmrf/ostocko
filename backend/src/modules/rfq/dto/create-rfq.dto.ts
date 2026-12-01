import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsValidProductName } from '../../../common/decorators/is-valid-product-name.decorator';

export class CreateRfqItemDto {
  @IsString({ message: 'Product name is required' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @MinLength(2, { message: 'Product name must be at least 2 characters' })
  @MaxLength(200, { message: 'Product name must be at most 200 characters' })
  @IsValidProductName()
  productName: string;

  @IsInt({ message: 'Quantity must be a whole number' })
  @Min(1, { message: 'Quantity must be at least 1' })
  @Max(2147483647, { message: 'Quantity cannot exceed 2,147,483,647' })
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  specifications?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  // Path returned by POST /uploads/product-image (relative app URL).
  @IsOptional()
  @IsString()
  @MaxLength(500)
  productImageUrl?: string;
}

class CreateRfqMappingItemDto {
  @IsInt({ message: 'Item index must be a whole number' })
  @Min(0, { message: 'Item index cannot be negative' })
  itemIndex: number;

  @IsString()
  catalogProductId: string;

  @IsString()
  productName: string;

  @IsNumber({}, { message: 'Unit price must be a number' })
  @Min(0.01, { message: 'Unit price must be at least 0.01' })
  @Max(99999999.99, { message: 'Unit price cannot exceed 99,999,999.99' })
  unitPrice: number;

  @IsOptional()
  @IsNumber({}, { message: 'Discount must be a number' })
  @Min(0, { message: 'Discount cannot be negative' })
  @Max(100, { message: 'Discount cannot exceed 100%' })
  discountPercent?: number;

  @IsOptional()
  @IsInt({ message: 'Quantity must be a whole number' })
  @Min(0, { message: 'Quantity cannot be negative' })
  @Max(2147483647, { message: 'Quantity cannot exceed 2,147,483,647' })
  quantity?: number;

  @IsOptional()
  @IsInt({ message: 'Promo quantity must be a whole number' })
  @Min(0, { message: 'Promo quantity cannot be negative' })
  @Max(2147483647, { message: 'Promo quantity cannot exceed 2,147,483,647' })
  promoQuantity?: number;

  @IsOptional()
  @IsInt({ message: 'Free quantity must be a whole number' })
  @Min(0, { message: 'Free quantity cannot be negative' })
  @Max(2147483647, { message: 'Free quantity cannot exceed 2,147,483,647' })
  freeQuantity?: number;

  @IsOptional()
  @IsString()
  manufacturer?: string;
}

class CreateSupplierMappingDto {
  @IsString()
  externalSupplierId: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateRfqMappingItemDto)
  mappedItems: CreateRfqMappingItemDto[];
}

export class CreateRfqDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @MinLength(1, { message: 'Title is required' })
  @MaxLength(200, { message: 'Title must be at most 200 characters' })
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  // RFQ response/expiration deadline.
  @IsOptional()
  @IsDateString({}, { message: 'Deadline must be a valid date' })
  deadline?: string;

  // Date the goods are needed by.
  @IsOptional()
  @IsDateString({}, { message: 'Delivery date must be a valid date' })
  requiredDeliveryDate?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'At least one item is required' })
  @ValidateNested({ each: true })
  @Type(() => CreateRfqItemDto)
  items: CreateRfqItemDto[];

  // Selected platform supplier organization IDs. Optional for a DRAFT (can be added
  // later); required (along with externalSupplierIds) when status is SENT.
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supplierIds?: string[];

  // Selected external supplier IDs. Optional for a DRAFT (can be added
  // later); required (along with supplierIds) when status is SENT.
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  externalSupplierIds?: string[];

  // Explicit intent: 'DRAFT' (default) saves without sending; 'SENT' sends the
  // RFQ to the selected suppliers immediately.
  @IsOptional()
  @IsIn(['DRAFT', 'SENT'])
  status?: 'DRAFT' | 'SENT';

  // RFQ kind: STANDARD (default, full flow) or URGENT (emergency order).
  @IsOptional()
  @IsIn(['STANDARD', 'URGENT'])
  type?: 'STANDARD' | 'URGENT';

  // URGENT only: cap on number of quotations accepted. Omit/null = unlimited.
  // Enforced server-side on quotation submit.
  @IsOptional()
  @IsInt({ message: 'Max quotations must be a whole number' })
  @Min(1, { message: 'Must be at least 1' })
  @Max(2147483647, { message: 'Value cannot exceed 2,147,483,647' })
  maxQuotations?: number;

  // Catalog mappings for external suppliers
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateSupplierMappingDto)
  supplierMappings?: CreateSupplierMappingDto[];
}
