import { z } from 'zod';

// Phone: allows +, digits, spaces, dashes, parens — 7-20 chars
const phoneRegex = /^\+?[\d\s\-()]{7,20}$/;

// Platform settings schema — matches backend DTO constraints
export const platformSettingsSchema = z.object({
  // ── App Info ──────────────────────────────────────────────────────────────
  platformName: z
    .string()
    .min(1, 'Platform name is required')
    .max(100, 'Platform name must be at most 100 characters'),
  supportEmail: z
    .string()
    .min(1, 'Support email is required')
    .email('Invalid email address')
    .max(254, 'Email must be at most 254 characters'),
  platformUrl: z
    .string()
    .url('Invalid URL')
    .max(2048, 'URL must be at most 2048 characters'),
  supportPhone: z
    .string()
    .regex(phoneRegex, 'Invalid phone number')
    .max(20, 'Phone must be at most 20 characters')
    .optional()
    .nullable(),

  // ── Branding & SEO ────────────────────────────────────────────────────────
  logoUrl: z.string().max(2048).optional().nullable(),
  logoLightUrl: z.string().max(2048).optional().nullable(),
  logoDarkUrl: z.string().max(2048).optional().nullable(),
  logoIconUrl: z.string().max(2048).optional().nullable(),
  logoIconDarkUrl: z.string().max(2048).optional().nullable(),
  faviconUrl: z.string().max(2048).optional().nullable(),
  ogImageUrl: z.string().max(2048).optional().nullable(),
  seoTitle: z
    .string()
    .max(70, 'SEO title should be at most 70 characters')
    .optional()
    .nullable(),
  seoDescription: z
    .string()
    .max(160, 'SEO description should be at most 160 characters')
    .optional()
    .nullable(),

  // ── Mail Delivery ─────────────────────────────────────────────────────────
  mailFromAddress: z
    .string()
    .email('Invalid email address')
    .max(254, 'Email must be at most 254 characters')
    .optional()
    .nullable(),
  mailFromName: z
    .string()
    .max(64, 'Sender name must be at most 64 characters')
    .optional()
    .nullable(),
  mailReplyToAddress: z
    .string()
    .email('Invalid email address')
    .max(254, 'Email must be at most 254 characters')
    .optional()
    .nullable(),
  mailReplyToName: z
    .string()
    .max(64, 'Sender name must be at most 64 characters')
    .optional()
    .nullable(),
  mailHeaders: z
    .record(z.string(), z.string())
    .optional()
    .nullable(),

  // ── Access & Limits ───────────────────────────────────────────────────────
  allowSelfRegistration: z.boolean(),
  requireEmailVerification: z.boolean(),
  enableAuditLogging: z.boolean(),
  maintenanceMode: z.boolean(),
  maintenanceMessage: z.string().optional(),
  maxUsersPerOrganization: z.number().int().positive().optional(),

  // ── Billing ───────────────────────────────────────────────────────────────
  billingEnabled: z.boolean().optional(),
  billingMode: z.enum(['sandbox', 'production']).optional(),
  requireSubscriptionPharmacy: z.boolean().optional(),
  requireSubscriptionSupplier: z.boolean().optional(),
  subscriptionRequirementEffectiveAtPharmacy: z
    .string()
    .nullable()
    .optional(),
  subscriptionRequirementEffectiveAtSupplier: z.string().nullable().optional(),

  // ── Legal ─────────────────────────────────────────────────────────────────
  privacyPolicy: z.string().max(100000, 'Privacy policy must be at most 100,000 characters').optional().nullable(),
  termsOfService: z.string().max(100000, 'Terms must be at most 100,000 characters').optional().nullable(),
  privacyPolicyUpdatedAt: z.string().nullable().optional(),
  termsOfServiceUpdatedAt: z.string().nullable().optional(),

  // ── Social Links ──────────────────────────────────────────────────────────
  socialLinkedinUrl: z.string().url('Invalid URL').max(2048).optional().nullable().or(z.literal('')),
  socialTwitterUrl: z.string().url('Invalid URL').max(2048).optional().nullable().or(z.literal('')),
  socialFacebookUrl: z.string().url('Invalid URL').max(2048).optional().nullable().or(z.literal('')),
  socialInstagramUrl: z.string().url('Invalid URL').max(2048).optional().nullable().or(z.literal('')),
});

export type PlatformSettingsInput = z.infer<typeof platformSettingsSchema>;

// Sub-schemas for individual sheets (partial — only the fields each sheet owns)
export const appInfoSchema = platformSettingsSchema.pick({
  platformName: true,
  supportEmail: true,
  platformUrl: true,
  supportPhone: true,
});

export const brandingSchema = platformSettingsSchema.pick({
  logoUrl: true,
  faviconUrl: true,
  ogImageUrl: true,
  seoTitle: true,
  seoDescription: true,
});

export const logoSchema = platformSettingsSchema.pick({
  logoUrl: true,
  logoLightUrl: true,
  logoDarkUrl: true,
  logoIconUrl: true,
  logoIconDarkUrl: true,
});

export const mailSchema = platformSettingsSchema.pick({
  mailFromAddress: true,
  mailFromName: true,
  mailReplyToAddress: true,
  mailReplyToName: true,
  mailHeaders: true,
});

export const accessSchema = platformSettingsSchema.pick({
  maxUsersPerOrganization: true,
  allowSelfRegistration: true,
  requireEmailVerification: true,
});

export const systemSchema = platformSettingsSchema.pick({
  enableAuditLogging: true,
  maintenanceMode: true,
  maintenanceMessage: true,
});

export const legalPrivacySchema = platformSettingsSchema.pick({
  privacyPolicy: true,
});

export const legalTermsSchema = platformSettingsSchema.pick({
  termsOfService: true,
});

export const socialLinksSchema = platformSettingsSchema.pick({
  socialLinkedinUrl: true,
  socialTwitterUrl: true,
  socialFacebookUrl: true,
  socialInstagramUrl: true,
});
