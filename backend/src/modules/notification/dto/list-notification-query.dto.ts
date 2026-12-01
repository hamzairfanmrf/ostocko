import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { NotificationType } from '@db';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';

export class ListNotificationQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(NotificationType)
  type?: NotificationType;

  @IsOptional()
  @IsIn(['true', 'false'])
  isRead?: string;
}
