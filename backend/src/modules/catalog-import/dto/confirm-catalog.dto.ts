import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ConfirmCatalogDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  @ApiPropertyOptional()
  notes?: string;
}
