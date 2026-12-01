import { z } from 'zod';
import { PROVIDER_KEYS } from '@/types/billing';
import { PLAN_CURRENCY_CODES } from '@/constants/currencies';

// ── Billing providers (metadata-only; env-based credentials) ───────────────

export const updateProviderSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100).optional(),
  description: z.string().max(500).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  isDefault: z.boolean().optional(),
  providerKey: z.enum(PROVIDER_KEYS, {
    message: 'Unsupported provider key',
  }).optional(),
  environment: z.enum(['sandbox', 'production']).optional(),
});

export type UpdateProviderInput = z.infer<typeof updateProviderSchema>;
export type UpdateProviderFormValues = z.input<typeof updateProviderSchema>;

// ── Feature registry (metadata only; key is immutable) ─────────────────────

export const updateFeatureSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100).optional(),
  description: z.string().max(500).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  supportsLimit: z.boolean().optional(),
});

export type UpdateFeatureInput = z.infer<typeof updateFeatureSchema>;
export type UpdateFeatureFormValues = z.input<typeof updateFeatureSchema>;

// ── Billing plans ──────────────────────────────────────────────────────────

export const createPlanSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  description: z.string().max(1000).optional(),
  organizationType: z.enum(['PHARMACY', 'SUPPLIER']),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']),
  displayOrder: z.coerce.number().int().min(0),
  label: z.enum(['BASIC', 'PRO', 'ENTERPRISE']).nullable().optional(),
  allowTrial: z.boolean(),
  trialDuration: z.coerce.number().int().min(1).nullable().optional(),
  trialDurationUnit: z.enum(['day', 'month', 'year']).nullable().optional(),
  features: z.array(
    z.object({
      featureId: z.string(),
      limit: z.number().int().min(0).nullable().optional(),
    })
  ).min(1, 'A plan must have at least one feature').optional(),
});

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type CreatePlanFormValues = z.input<typeof createPlanSchema>;

export const updatePlanSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120).optional(),
  description: z.string().max(1000).optional(),
  organizationType: z.enum(['PHARMACY', 'SUPPLIER']).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  label: z.enum(['BASIC', 'PRO', 'ENTERPRISE']).nullable().optional(),
  allowTrial: z.boolean().optional(),
  trialDuration: z.coerce.number().int().min(1).nullable().optional(),
  trialDurationUnit: z.enum(['day', 'month', 'year']).nullable().optional(),
});

export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type UpdatePlanFormValues = z.input<typeof updatePlanSchema>;

// ── Plan prices (amount entered in major units, converted to minor on submit) ──
// providerProductId / providerPriceId are NOT user-editable — they are managed
// by the sync service after Paddle creates the product/price. Every-N intervals
// are not supported, so billingInterval is only month/year and count is always 1.

export const planPriceSchema = z.object({
  providerId: z.string().min(1, 'Provider is required'),
  currency: z.enum(PLAN_CURRENCY_CODES, {
    error: `Currency must be one of: ${PLAN_CURRENCY_CODES.join(', ')}`,
  }),
  amount: z.string().refine(
    (value) => value.trim() !== '' && !Number.isNaN(Number(value)) && Number(value) >= 0,
    'Amount must be a positive number',
  ),
  billingInterval: z.enum(['month', 'year'] as const, {
    error: 'Billing interval must be month or year',
  }),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']),
});

export type PlanPriceInput = z.infer<typeof planPriceSchema>;
export type PlanPriceFormValues = z.input<typeof planPriceSchema>;

// ── Plan trials ────────────────────────────────────────────────────────────

export const trialSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  duration: z.coerce.number().int().min(1, 'Duration must be at least 1'),
  durationUnit: z.enum(['day', 'month', 'year']),
  priority: z.coerce.number().int().min(0),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

export type TrialInput = z.infer<typeof trialSchema>;
export type TrialFormValues = z.input<typeof trialSchema>;

export const updateTrialSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80).optional(),
  duration: z.coerce.number().int().min(1).optional(),
  durationUnit: z.enum(['day', 'month', 'year']).optional(),
  priority: z.coerce.number().int().min(0).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export type UpdateTrialInput = z.infer<typeof updateTrialSchema>;

// ── Plan features (bulk replace payload) ───────────────────────────────────

export const planFeatureInputSchema = z.object({
  featureId: z.string().min(1),
  limit: z.coerce.number().int().min(0).nullable().optional(),
});

export const planFeaturesSchema = z.object({
  features: z.array(planFeatureInputSchema).default([]),
});

export type PlanFeaturesInput = z.infer<typeof planFeaturesSchema>;
export type PlanFeatureItemInput = z.infer<typeof planFeatureInputSchema>;

// ── Org-facing checkout (Phase 3.1) ─────────────────────────────────────────

export const createCheckoutSchema = z.object({
  planId: z.string().min(1, 'Plan is required'),
  priceId: z.string().min(1, 'Price is required'),
  applyTrial: z.boolean().optional(),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
});

export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;
export type CreateCheckoutFormValues = z.input<typeof createCheckoutSchema>;