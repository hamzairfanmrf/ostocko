import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  IsArray,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PlanFeatureInputDto } from './update-plan-features.dto';
import {
  OrganizationType,
  PlanLabel,
  PlanStatus,
  TrialDurationUnit,
} from '@db';

export class CreatePlanDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ enum: OrganizationType })
  @IsEnum(OrganizationType)
  organizationType: OrganizationType;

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

  @ApiPropertyOptional({
    description: 'Whether the plan offers a trial (Paddle-style switch).',
  })
  @IsOptional()
  @IsBoolean()
  allowTrial?: boolean;

  @ApiPropertyOptional({
    description: 'Default trial length. Required when allowTrial is true.',
  })
  @ValidateIf((o: { allowTrial?: boolean }) => o.allowTrial === true)
  @IsInt()
  @Min(1)
  trialDuration?: number;

  @ApiPropertyOptional({
    enum: TrialDurationUnit,
    description: 'Required when allowTrial is true.',
  })
  @ValidateIf((o: { allowTrial?: boolean }) => o.allowTrial === true)
  @IsEnum(TrialDurationUnit)
  trialDurationUnit?: TrialDurationUnit;

  @ApiPropertyOptional({
    description:
      'Billing provider ids to synchronously sync this plan to. If any provider sync fails, the whole plan create is rolled back.',
    type: [String],
  })
  @IsOptional()
  @IsString({ each: true })
  providerIds?: string[];

  @ApiProperty({
    description: 'Features to attach to the plan upon creation.',
    type: [PlanFeatureInputDto],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'A plan must have at least one feature' })
  @ValidateNested({ each: true })
  @Type(() => PlanFeatureInputDto)
  features: PlanFeatureInputDto[];
}
