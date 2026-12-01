import { IsOptional, IsString, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class OptimizationQueryDto {
  @ApiProperty({
    required: false,
    description: 'Filter by product category',
  })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty({
    required: false,
    description: 'Filter by supplier name',
  })
  @IsOptional()
  @IsString()
  suppliers?: string;

  @ApiProperty({
    required: false,
    description: 'Show only best deals',
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  bestDealsOnly?: boolean;

  @ApiProperty({
    required: false,
    description: 'Sort by: score or price',
  })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiProperty({
    required: false,
    description: 'Date range for optimization',
  })
  @IsOptional()
  @IsString()
  dateRange?: string;
}
