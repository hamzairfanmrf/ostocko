import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsCuid } from '@/common/decorators/is-cuid.decorator';
import { IsNotPastExpiryDate } from '@/common/decorators/is-not-past-expiry-date.decorator';

export class CreateQuotationItemDto {
  @IsCuid()
  rfqItemId: string;

  @IsNumber({}, { message: 'Unit price must be a number' })
  @Min(0.01, { message: 'Unit price must be at least 0.01' })
  @Max(99999999.99, { message: 'Unit price cannot exceed 99,999,999.99' })
  unitPrice: number;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @IsOptional()
  @IsNumber({}, { message: 'Discount must be a number' })
  @Min(0, { message: 'Discount cannot be negative' })
  @Max(100, { message: 'Discount cannot exceed 100%' })
  discountPercent?: number;

  @IsOptional()
  @Transform(
    ({ obj }: { obj: Record<string, unknown> }) =>
      obj.freeQuantity ?? obj.freeUnits,
  )
  @IsInt({ message: 'Free quantity must be a whole number' })
  @Min(0, { message: 'Free quantity cannot be negative' })
  @Max(2147483647, { message: 'Free quantity cannot exceed 2,147,483,647' })
  freeQuantity?: number;

  // Alias for frontend `freeUnits` (maps to freeQuantity via Transform above).
  @IsOptional()
  @IsInt({ message: 'Free quantity must be a whole number' })
  @Min(0, { message: 'Free quantity cannot be negative' })
  @Max(2147483647, { message: 'Free quantity cannot exceed 2,147,483,647' })
  freeUnits?: number;

  @IsOptional()
  @IsInt({ message: 'Available quantity must be a whole number' })
  @Min(0, { message: 'Available quantity cannot be negative' })
  @Max(2147483647, {
    message: 'Available quantity cannot exceed 2,147,483,647',
  })
  availableQuantity?: number;

  @IsOptional()
  @IsDateString({}, { message: 'Expiry date must be a valid date' })
  @IsNotPastExpiryDate()
  expiryDate?: string;

  @IsOptional()
  @IsInt({ message: 'Promo quantity must be a whole number' })
  @Min(0, { message: 'Promo quantity cannot be negative' })
  @Max(2147483647, { message: 'Promo quantity cannot exceed 2,147,483,647' })
  promoQuantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  manufacturer?: string;

  @IsOptional()
  @IsInt({ message: 'Lead time must be a whole number' })
  @Min(1, { message: 'Lead time must be at least 1 day' })
  @Max(2147483647, { message: 'Lead time cannot exceed 2,147,483,647' })
  leadTimeDays?: number;

  @IsOptional()
  @IsInt({ message: 'MOQ must be a whole number' })
  @Min(0, { message: 'MOQ cannot be negative' })
  @Max(2147483647, { message: 'MOQ cannot exceed 2,147,483,647' })
  moq?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CreateQuotationDto {
  @IsCuid()
  rfqId: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Delivery date must be a valid date' })
  deliveryDate?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Valid until date must be a valid date' })
  validUntil?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateQuotationItemDto)
  items: CreateQuotationItemDto[];
}
