import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class SyncPlanDto {
  @ApiProperty({ description: 'BillingProvider id to sync to' })
  @IsString()
  providerId: string;
}
