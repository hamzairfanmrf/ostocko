import { IsEnum, IsOptional } from 'class-validator';
import { AwardOutcomeStatus } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListAwardQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(AwardOutcomeStatus)
  status?: AwardOutcomeStatus;
}
