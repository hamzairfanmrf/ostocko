import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreateQuotationItemDto } from './create-quotation.dto';

export class UpdateQuotationDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'Notes must be at most 5000 characters' })
  notes?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Delivery date must be a valid date' })
  deliveryDate?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Valid until date must be a valid date' })
  validUntil?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one item is required' })
  @ValidateNested({ each: true })
  @Type(() => CreateQuotationItemDto)
  items?: CreateQuotationItemDto[];
}
