import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class PreviewSubscriptionChangeDto {
  @ApiProperty({
    description: 'Target active price id belonging to an available plan',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  priceId: string;
}
