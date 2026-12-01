import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Admin provisioning of a MANUAL subscription — grants an organization a plan
 * directly, with no provider checkout. Used for the platform's own org and
 * partners that settle locally instead of paying through the billing provider.
 */
export class GrantSubscriptionDto {
  @ApiProperty({ description: 'Organization receiving the subscription' })
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiProperty({
    description: 'Active plan id available to the organization type',
  })
  @IsString()
  @IsNotEmpty()
  planId: string;

  @ApiProperty({
    description:
      "Active price id of the plan. Defaults to the plan's first active price.",
  })
  @IsOptional()
  @IsString()
  priceId?: string;

  @ApiPropertyOptional({
    description:
      'Trial length in days when the grant should start as a trial. Omit for an immediately-active subscription.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  trialDays?: number;

  @ApiPropertyOptional({
    description: 'Reason/note for the grant (audit trail).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
