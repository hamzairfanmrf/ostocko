import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class UpdateSettingsDto {
  // ── App Info ──────────────────────────────────────────────────────────────
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  platformName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  supportEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  @MaxLength(2048)
  platformUrl?: string;

  @ApiPropertyOptional({
    description: 'E.164 or local phone number',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  supportPhone?: string | null;

  // ── Branding & SEO ────────────────────────────────────────────────────────
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  logoUrl?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Full logo on light background',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  logoLightUrl?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Full logo on dark background (sidebar)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  logoDarkUrl?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Square mark / icon for collapsed sidebar & mobile',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  logoIconUrl?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Dark variant of the mark (optional)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  logoIconDarkUrl?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  faviconUrl?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  ogImageUrl?: string | null;

  @ApiPropertyOptional({
    description: 'Recommended max 60 chars for Google',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(70)
  seoTitle?: string | null;

  @ApiPropertyOptional({
    description: 'Recommended max 155 chars for Google',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoDescription?: string | null;

  // ── Mail Delivery ─────────────────────────────────────────────────────────
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  mailFromAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  mailFromName?: string;

  @ApiPropertyOptional({ description: 'Reply-To address' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  mailReplyToAddress?: string | null;

  @ApiPropertyOptional({ description: 'Reply-To display name' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  mailReplyToName?: string | null;

  @ApiPropertyOptional({
    description: 'Custom RFC headers as object (e.g. {"X-Campaign":"launch"})',
    type: Object,
    nullable: true,
  })
  @IsOptional()
  mailHeaders?: Record<string, string> | null;

  // ── Access & Limits ───────────────────────────────────────────────────────
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowSelfRegistration?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireEmailVerification?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enableAuditLogging?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  maintenanceMessage?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @IsPositive()
  maxUsersPerOrganization?: number;

  @ApiPropertyOptional({
    description: 'Enable the billing administration UI/APIs',
  })
  @IsOptional()
  @IsBoolean()
  billingEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Global billing mode: sandbox routes through the sandbox provider, production through the live provider',
    enum: ['sandbox', 'production'],
  })
  @IsOptional()
  @IsIn(['sandbox', 'production'])
  billingMode?: 'sandbox' | 'production';

  @ApiPropertyOptional({
    description:
      'Require pharmacy organizations to hold an active subscription',
  })
  @IsOptional()
  @IsBoolean()
  requireSubscriptionPharmacy?: boolean;

  @ApiPropertyOptional({
    description:
      'Suppliers must subscribe when the requirement becomes effective',
  })
  @IsOptional()
  @IsBoolean()
  requireSubscriptionSupplier?: boolean;

  /** Accepts ISO date strings; null clears the requirement effective date. */
  @ApiPropertyOptional({
    description:
      'Effective from date for pharmacy organizations (ISO). Null = immediate',
    nullable: true,
  })
  @IsOptional()
  @IsDateString()
  subscriptionRequirementEffectiveAtPharmacy?: string | null;

  @ApiPropertyOptional({
    description:
      'Effective from date for supplier organizations (ISO). Null = immediate',
    nullable: true,
  })
  @IsOptional()
  @IsDateString()
  subscriptionRequirementEffectiveAtSupplier?: string | null;

  // ── Legal ───────────────────────────────────────────────────────────────────
  @ApiPropertyOptional({
    description: 'Privacy policy content (markdown/HTML). Null to clear.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100000)
  privacyPolicy?: string | null;

  @ApiPropertyOptional({
    description: 'Terms of service content (markdown/HTML). Null to clear.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100000)
  termsOfService?: string | null;

  // ── Social Links ──────────────────────────────────────────────────────────
  @ApiPropertyOptional({ description: 'LinkedIn URL', nullable: true })
  @IsOptional()
  @IsString()
  @IsUrl()
  @MaxLength(2048)
  socialLinkedinUrl?: string | null;

  @ApiPropertyOptional({ description: 'Twitter / X URL', nullable: true })
  @IsOptional()
  @IsString()
  @IsUrl()
  @MaxLength(2048)
  socialTwitterUrl?: string | null;

  @ApiPropertyOptional({ description: 'Facebook URL', nullable: true })
  @IsOptional()
  @IsString()
  @IsUrl()
  @MaxLength(2048)
  socialFacebookUrl?: string | null;

  @ApiPropertyOptional({ description: 'Instagram URL', nullable: true })
  @IsOptional()
  @IsString()
  @IsUrl()
  @MaxLength(2048)
  socialInstagramUrl?: string | null;
}
