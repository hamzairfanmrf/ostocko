import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  ValidateNested,
} from 'class-validator';
import {
  OrganizationVerificationActivationPolicy,
  VerificationDocumentRequirement,
  VerificationDocumentType,
} from '@db';

export class VerificationDocumentRequirementDto {
  @ApiProperty({ enum: VerificationDocumentType })
  @IsEnum(VerificationDocumentType)
  documentType!: VerificationDocumentType;

  @ApiProperty({ enum: VerificationDocumentRequirement })
  @IsEnum(VerificationDocumentRequirement)
  requirement!: VerificationDocumentRequirement;

  @ApiPropertyOptional({
    description: 'Turn the requirement off without deleting uploads',
  })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpdateVerificationPolicyDto {
  @ApiPropertyOptional({
    description: 'Globally toggle organization verification',
  })
  @IsOptional()
  @IsBoolean()
  verificationEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'How verification applies to existing organizations when enabled',
    enum: OrganizationVerificationActivationPolicy,
  })
  @IsOptional()
  @IsIn(['IMMEDIATE', 'GRACE_PERIOD'])
  activationPolicy?: 'IMMEDIATE' | 'GRACE_PERIOD';

  @ApiPropertyOptional({
    description: 'Grace period (days) for existing organizations',
  })
  @IsOptional()
  @IsInt()
  @IsPositive()
  gracePeriodDays?: number;

  @ApiPropertyOptional({
    description: 'Per-document requirements (upserted, never deleted)',
    type: [VerificationDocumentRequirementDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => VerificationDocumentRequirementDto)
  documents?: VerificationDocumentRequirementDto[];
}
