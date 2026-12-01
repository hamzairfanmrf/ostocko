import { IsOptional, IsEnum, IsIn } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CatalogStatus } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

const ALLOWED_SORT = ['createdAt', 'updatedAt', 'status', 'sourceType', 'name'];

export class ListSupplierCatalogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CatalogStatus })
  @IsOptional()
  @IsEnum(CatalogStatus)
  status?: CatalogStatus;

  @ApiPropertyOptional({ enum: ALLOWED_SORT })
  @IsOptional()
  @IsIn(ALLOWED_SORT)
  sortBy?: string = 'createdAt';
}
