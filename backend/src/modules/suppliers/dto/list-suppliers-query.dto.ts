import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export enum SupplierType {
  PLATFORM = 'PLATFORM',
  EXTERNAL = 'EXTERNAL',
}

export class ListSuppliersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(SupplierType)
  @ApiPropertyOptional({
    enum: SupplierType,
    description: 'Filter by supplier type',
  })
  type?: SupplierType;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @ApiPropertyOptional({
    description: 'Filter by exact city (case-insensitive)',
  })
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @ApiPropertyOptional({
    description: 'Filter by exact municipality (case-insensitive)',
  })
  municipality?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @ApiPropertyOptional({
    description: 'Filter by exact state/region (case-insensitive)',
  })
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @ApiPropertyOptional({
    description: 'Filter by exact country (case-insensitive)',
  })
  country?: string;
}
