import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PlanTrialStatus, TrialDurationUnit } from '@db';

export class CreatePlanTrialDto {
  @ApiProperty({ description: 'Trial definition name, e.g. 7-day no card' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  duration: number;

  @ApiProperty({ enum: TrialDurationUnit })
  @IsEnum(TrialDurationUnit)
  durationUnit: TrialDurationUnit;

  @ApiPropertyOptional({ enum: PlanTrialStatus })
  @IsOptional()
  @IsEnum(PlanTrialStatus)
  status?: PlanTrialStatus;

  @ApiPropertyOptional({ description: 'Lower number wins when eligible' })
  @IsOptional()
  @IsInt()
  @Min(0)
  priority?: number = 0;
}
