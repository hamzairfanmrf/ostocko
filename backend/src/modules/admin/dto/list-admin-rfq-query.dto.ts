import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { RfqStatus } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListAdminRfqQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RfqStatus })
  @IsOptional()
  @IsEnum(RfqStatus)
  status?: RfqStatus;

  @ApiPropertyOptional({ description: 'Filter by owning organization id' })
  @IsOptional()
  @IsString()
  organizationId?: string;
}
