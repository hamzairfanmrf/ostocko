import {
  IsOptional,
  IsInt,
  Min,
  Max,
  IsIn,
  IsString,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number = 20;

  @IsOptional()
  @IsIn([
    'createdAt',
    'updatedAt',
    'firstName',
    'lastName',
    'email',
    'name',
    'status',
    'type',
    'productName',
    'quantity',
  ])
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @IsString()
  search?: string;

  /** Inclusive lower bound of a date range filter (ISO date or date-time). */
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  /** Inclusive upper bound of a date range filter (ISO date or date-time). */
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  /**
   * Which date field the date range applies to. Entities validate this against
   * their own allowlist before it reaches Prisma (falls back to `createdAt`).
   */
  @IsOptional()
  @IsString()
  dateField?: string;
}
