import { IsEnum, IsOptional } from 'class-validator';
import { OrganizationType } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListOrganizationInviteQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(OrganizationType)
  organizationType?: OrganizationType;
}
