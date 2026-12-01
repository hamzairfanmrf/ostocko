import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  OrganizationType,
  PlanLabel,
  PlanStatus,
  TrialDurationUnit,
} from '@db';

export class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ enum: OrganizationType })
  @IsOptional()
  @IsEnum(OrganizationType)
  organizationType?: OrganizationType;

  @ApiPropertyOptional({ enum: PlanStatus })
  @IsOptional()
  @IsEnum(PlanStatus)
  status?: PlanStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional({ enum: PlanLabel })
  @IsOptional()
  @IsEnum(PlanLabel)
  label?: PlanLabel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowTrial?: boolean;

  @ApiPropertyOptional({
    description:
      'Default trial length. Required when allowTrial is set to true.',
  })
  @ValidateIf((o: { allowTrial?: boolean }) => o.allowTrial === true)
  @IsInt()
  @Min(1)
  trialDuration?: number;

  @ApiPropertyOptional({
    enum: TrialDurationUnit,
    description: 'Required when allowTrial is set to true.',
  })
  @ValidateIf((o: { allowTrial?: boolean }) => o.allowTrial === true)
  @IsEnum(TrialDurationUnit)
  trialDurationUnit?: TrialDurationUnit;
}
