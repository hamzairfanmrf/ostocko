import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsCuid } from '@/common/decorators/is-cuid.decorator';

export class AwardItemDto {
  @IsCuid()
  quotationItemId: string;

  @IsInt()
  @Min(1)
  awardedQuantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  overAwardReason?: string;

  @IsOptional()
  @IsDateString()
  expectedDeliveryDate?: string;
}

export class CreateAwardDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AwardItemDto)
  allocations: AwardItemDto[];
}
