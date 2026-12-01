import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ArrayMinSize,
  ValidateNested,
} from 'class-validator';

export class PlanFeatureInputDto {
  @ApiProperty({ description: 'Backend-owned Feature id (from the registry)' })
  @IsString()
  featureId: string;

  @ApiPropertyOptional({
    description:
      'Usage cap for features that support limits. null = unlimited, number = cap. Omit for features without limits.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  limit?: number | null;
}

export class UpdatePlanFeaturesDto {
  @ApiProperty({ type: [PlanFeatureInputDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'A plan must have at least one feature' })
  @ValidateNested({ each: true })
  @Type(() => PlanFeatureInputDto)
  features: PlanFeatureInputDto[];
}
