import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PlanTrialStatus, TrialDurationUnit } from '@db';

export class UpdatePlanTrialDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  duration?: number;

  @ApiPropertyOptional({ enum: TrialDurationUnit })
  @IsOptional()
  @IsEnum(TrialDurationUnit)
  durationUnit?: TrialDurationUnit;

  @ApiPropertyOptional({ enum: PlanTrialStatus })
  @IsOptional()
  @IsEnum(PlanTrialStatus)
  status?: PlanTrialStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  priority?: number;
}
