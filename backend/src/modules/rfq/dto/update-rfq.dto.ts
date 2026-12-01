import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CreateRfqItemDto } from './create-rfq.dto';

export class UpdateRfqDto {
  @IsOptional()
  @IsString({ message: 'Title is required' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @MinLength(1, { message: 'Title is required' })
  @MaxLength(200, { message: 'Title must be at most 200 characters' })
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'Description must be at most 5000 characters' })
  description?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Deadline must be a valid date' })
  deadline?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Delivery date must be a valid date' })
  requiredDeliveryDate?: string;

  // Replaces the saved platform supplier selection on the draft.
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supplierIds?: string[];

  // Replaces the saved external supplier selection on the draft.
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  externalSupplierIds?: string[];

  // When provided, fully replaces the RFQ's item set.
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one item is required' })
  @ValidateNested({ each: true })
  @Type(() => CreateRfqItemDto)
  items?: CreateRfqItemDto[];
}
