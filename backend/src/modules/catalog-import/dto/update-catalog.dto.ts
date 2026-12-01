import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateCatalogDto {
  @ApiPropertyOptional({ description: 'Supplier name' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  supplierName?: string;

  @ApiPropertyOptional({ description: 'Supplier email' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  supplierEmail?: string;

  @ApiPropertyOptional({ description: 'Supplier phone' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  supplierPhone?: string;
}
