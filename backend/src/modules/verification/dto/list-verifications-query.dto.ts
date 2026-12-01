import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { OrganizationVerificationStatus } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListVerificationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter organizations by verification status',
    enum: OrganizationVerificationStatus,
  })
  @IsOptional()
  @IsEnum(OrganizationVerificationStatus)
  status?: OrganizationVerificationStatus;
}
