import { IsOptional, IsIn } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListCatalogProductsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['productName', 'unitPrice', 'currency', 'createdAt', 'updatedAt'])
  @ApiPropertyOptional({
    enum: ['productName', 'unitPrice', 'currency', 'createdAt', 'updatedAt'],
  })
  sortBy?: string = 'createdAt';
}
