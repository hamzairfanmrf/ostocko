import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class UpdateRfqMetaDto {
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

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Max quotations must be a whole number' })
  @Min(1, { message: 'Must be at least 1' })
  @Max(2147483647, { message: 'Value cannot exceed 2,147,483,647' })
  maxQuotations?: number;
}
