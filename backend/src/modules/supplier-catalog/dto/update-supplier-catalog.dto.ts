import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateSupplierCatalogDto {
  @ApiPropertyOptional({ description: 'Display name for this catalog' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  name?: string;
}
