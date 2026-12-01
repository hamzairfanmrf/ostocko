import { IsEnum, IsOptional } from 'class-validator';
import { PurchaseOrderStatus } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListPurchaseOrderQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PurchaseOrderStatus)
  status?: PurchaseOrderStatus;
}
