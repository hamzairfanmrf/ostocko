import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { RfqStatus, SupplierInvitationStatus } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListRfqQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(RfqStatus)
  status?: RfqStatus;

  // Filter by RFQ kind — the urgent-request list uses type=URGENT.
  @IsOptional()
  @IsIn(['STANDARD', 'URGENT'])
  type?: 'STANDARD' | 'URGENT';

  @IsOptional()
  @IsEnum(SupplierInvitationStatus)
  invitationStatus?: SupplierInvitationStatus;
}
