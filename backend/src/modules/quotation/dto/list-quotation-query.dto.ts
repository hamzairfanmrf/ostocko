import { IsEnum, IsOptional } from 'class-validator';
import { QuotationStatus } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListQuotationQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(QuotationStatus)
  status?: QuotationStatus;
}
