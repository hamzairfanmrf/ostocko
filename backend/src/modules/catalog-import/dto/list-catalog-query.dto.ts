import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';
import { CatalogStatus } from '@db';

export class ListCatalogQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(CatalogStatus)
  @ApiPropertyOptional({ enum: CatalogStatus })
  status?: CatalogStatus;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ description: 'Filter by external supplier ID' })
  externalSupplierId?: string;
}
