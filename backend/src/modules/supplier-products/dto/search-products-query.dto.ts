import { IsOptional, IsString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchProductsQueryDto {
  @ApiPropertyOptional({
    description: 'Search term (product name, manufacturer)',
    example: 'amoxicillin',
  })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Max results (1-20)', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 10;

  @ApiPropertyOptional({ description: 'Filter to platform suppliers only' })
  @IsOptional()
  @IsString()
  type?: 'PLATFORM' | 'EXTERNAL' | 'ALL';
}
