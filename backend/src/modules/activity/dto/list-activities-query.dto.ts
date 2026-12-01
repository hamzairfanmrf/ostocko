import { IsDateString, IsEnum, IsOptional } from 'class-validator';
import { ActivityAction, ActivityCategory } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListActivitiesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ActivityCategory)
  category?: ActivityCategory;

  @IsOptional()
  @IsEnum(ActivityAction)
  action?: ActivityAction;

  /** ISO date; includes activities created at or after this instant. */
  @IsOptional()
  @IsDateString()
  from?: string;

  /** ISO date; includes activities created at or before this instant. */
  @IsOptional()
  @IsDateString()
  to?: string;
}
