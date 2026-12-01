// Billing Administration (Phase 1B) — mirrors the backend billing module contracts.
// Amounts are stored/transferred in minor units (e.g. cents); currency is ISO 4217.

export const PROVIDER_KEYS = ['paddle'] as const;
export type ProviderKey = (typeof PROVIDER_KEYS)[number];

export type BillingProviderStatus = 'ACTIVE' | 'INACTIVE';
export type BillingProviderEnvironment = 'sandbox' | 'production';
export type PlanStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type PlanLabel = 'BASIC' | 'PRO' | 'ENTERPRISE';
export type PlanPriceStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type BillingInterval = 'day' | 'month' | 'year';
export type FeatureLimitType = 'BOOLEAN' | 'COUNT' | 'UNLIMITED';
export type FeatureStatus = 'ACTIVE' | 'INACTIVE';
export type TrialDurationUnit = 'day' | 'month' | 'year';
export type PlanTrialStatus = 'ACTIVE' | 'INACTIVE';
export type ProviderSyncStatus = 'NOT_SYNCED' | 'SYNCING' | 'SYNCED' | 'FAILED';
export type ProviderEventStatus =
  | 'RECEIVED'
  | 'PROCESSING'
  | 'PROCESSED'
  | 'FAILED'
  | 'IGNORED';

export interface BillingProvider {
  id: string;
  name: string;
  description: string | null;
  providerKey: string;
  environment: BillingProviderEnvironment;
  status: BillingProviderStatus;
  isDefault: boolean;
  /** Whether the provider's env-based credentials are present. */
  configured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderSummary {
  id: string;
  name: string;
  providerKey: string;
}

export interface PlanPrice {
  id: string;
  currency: string;
  amount: number;
  billingInterval: BillingInterval;
  billingIntervalCount: number;
  status: PlanPriceStatus;
  providerProductId: string | null;
  providerPriceId: string | null;
  syncStatus: ProviderSyncStatus;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  provider: ProviderSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderMapping {
  id: string;
  providerId: string;
  providerKey: string;
  providerName: string;
  providerProductId: string | null;
  syncStatus: ProviderSyncStatus;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  organizationType: 'PHARMACY' | 'SUPPLIER';
  status: PlanStatus;
  displayOrder: number;
  label: PlanLabel | null;
  allowTrial: boolean;
  trialDuration: number | null;
  trialDurationUnit: TrialDurationUnit | null;
  prices: PlanPrice[];
  providers: ProviderMapping[];
  createdAt: string;
  updatedAt: string;
}

export interface ProviderEvent {
  id: string;
  providerId: string;
  providerEventId: string;
  eventType: string;
  status: ProviderEventStatus;
  error: string | null;
  receivedAt: string;
  processedAt: string | null;
  payload: unknown;
}

export interface Feature {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  supportsLimit: boolean;
  /** Org types this feature applies to. Used to filter features when creating/editing plans. */
  applicableOrgTypes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanFeature {
  planId: string;
  featureId: string;
  featureKey: string;
  featureName: string;
  /** null = unlimited (only meaningful when feature.supportsLimit=true) */
  limit: number | null;
}

export interface PlanTrial {
  id: string;
  planId: string;
  name: string;
  duration: number;
  durationUnit: TrialDurationUnit;
  status: PlanTrialStatus;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

export interface BillingPlansQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  organizationType?: string;
  status?: string;
  sortBy?: string;
  order?: 'asc' | 'desc';
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

// ── Org-facing billing (Phase 3.1) ────────────────────────────────────────────
// Mirrors the organization billing endpoints consumed by the org pricing page.

export interface OrgPricingPrice {
  id: string;
  currency: string;
  amount: number;
  billingInterval: BillingInterval;
  billingIntervalCount: number;
  providerPriceId: string | null;
}

export interface OrgPricingFeature {
  featureKey: string;
  featureName: string;
  limit: number | null;
}

export interface OrgPricingPlanResponse {
  id: string;
  name: string;
  description: string | null;
  displayOrder: number;
  organizationType: 'PHARMACY' | 'SUPPLIER' | string;
  label: PlanLabel | null;
  allowTrial: boolean;
  trialDuration: number | null;
  trialDurationUnit: TrialDurationUnit | null;
  prices: OrgPricingPrice[];
  features: OrgPricingFeature[];
}

export interface OrganizationSubscriptionResponse {
  id: string;
  status: string;
  /** How the row was created: 'PROVIDER' (Paddle checkout) or 'MANUAL' (admin grant). */
  billingSource: string;
  providerStatus: string | null;
  providerSubscriptionId: string | null;
  planId: string;
  planName: string;
  planPriceId: string;
  currency: string;
  amount: number;
  billingInterval: BillingInterval;
  billingIntervalCount: number;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  startedAt: string | null;
  firstBilledAt: string | null;
  nextBilledAt: string | null;
  canceledAt: string | null;
  trialStart: string | null;
  trialEnd: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCheckoutInput {
  planId: string;
  priceId: string;
  applyTrial?: boolean;
  successUrl?: string;
  cancelUrl?: string;
}

export interface CreateCheckoutResponse {
  checkoutUrl: string;
  checkoutId?: string;
}

export interface OrgSubscriptionRestriction {
  /** Whether a subscription is required for the org's type (policy is ON). */
  required: boolean;
  /** Effective date for the org's type; null when enforced immediately. */
  effectiveAt: string | null;
  /** True when the policy is enforced and the org has no active subscription. */
  restricted: boolean;
}

export interface PendingCheckoutResponse {
  id: string;
  planId: string;
  planName: string;
  planPriceId: string;
  checkoutId: string | null;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface OrgBillingStatusResponse {
  subscription: OrganizationSubscriptionResponse | null;
  restriction: OrgSubscriptionRestriction;
  /** In-flight checkout between payment and webhook confirmation, if any. */
  pendingCheckout: PendingCheckoutResponse | null;
}

// ── Subscription management (Phase 3.2) ──────────────────────────────────────

export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'PAUSED'
  | 'CANCELED';

export type SubscriptionScheduledChangeType =
  | 'UPGRADE'
  | 'DOWNGRADE'
  | 'CANCEL'
  | 'PAUSE'
  | 'RESUME';

export type SubscriptionScheduledChangeStatus =
  | 'PENDING'
  | 'APPLIED'
  | 'CANCELED'
  | 'FAILED';

export interface SubscriptionScheduledChangeResponse {
  id: string;
  changeType: SubscriptionScheduledChangeType;
  status: SubscriptionScheduledChangeStatus;
  targetPlanId: string | null;
  targetPlanPriceId: string | null;
  effectiveAt: string | null;
  providerStatus: string | null;
  reason: string | null;
  createdAt: string;
}

export type SubscriptionHistoryEventType =
  | 'SUBSCRIBED'
  | 'TRIAL_STARTED'
  | 'TRIAL_ENDED'
  | 'PLAN_CHANGED'
  | 'RENEWED'
  | 'CANCELED'
  | 'PAUSED'
  | 'RESUMED'
  | 'PAST_DUE'
  | 'RECOVERED'
  | 'EXPIRED';

export interface SubscriptionHistoryResponse {
  id: string;
  eventType: SubscriptionHistoryEventType;
  fromStatus: SubscriptionStatus | null;
  toStatus: SubscriptionStatus;
  fromPlanId: string | null;
  toPlanId: string | null;
  fromPlanPriceId: string | null;
  toPlanPriceId: string | null;
  fromPlanName: string | null;
  toPlanName: string | null;
  amount: number | null;
  currency: string | null;
  startedAt: string | null;
  nextBilledAt: string | null;
  providerEventId: string | null;
  billingEmail: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  occurredAt: string;
}

export interface SubscriptionChangePreview {
  proratedAmount: number;
  currency: string;
  action: 'charge' | 'credit' | 'none';
  nextBilledAt: string | null;
}

export interface SubscriptionChangePreviewResponse {
  current: OrganizationSubscriptionResponse;
  targetPlan: { id: string; name: string };
  targetPrice: {
    id: string;
    currency: string;
    amount: number;
    billingInterval: BillingInterval;
    billingIntervalCount: number;
  };
  preview: SubscriptionChangePreview;
}

export interface SubscriptionLifecycleResult {
  ok: boolean;
  status: string;
  effectiveAt?: string | null;
  scheduledChange?: SubscriptionScheduledChangeResponse;
}

export interface PreviewChangeInput {
  priceId: string;
}

export interface ChangePlanInput {
  priceId: string;
}

export interface CancelSubscriptionInput {
  effectiveFrom?: 'immediately' | 'next_billing_period';
  reason?: string;
}

export interface ResumeSubscriptionInput {
  effectiveFrom?: 'immediately' | 'next_billing_period';
}

// ── Admin subscription management (Phase 3.3) ────────────────────────────────

export interface AdminPendingIntent {
  id: string;
  organizationId: string;
  organizationName: string;
  planId: string;
  planName: string;
  planPriceId: string;
  providerId: string;
  providerName: string;
  checkoutId: string | null;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface GrantSubscriptionInput {
  organizationId: string;
  planId: string;
  priceId?: string;
  trialDays?: number;
  reason?: string;
}

export interface GrantSubscriptionResult {
  ok: boolean;
  subscription: OrganizationSubscriptionResponse;
}

export interface AdminRenewInput {
  periodEnd?: string;
  reason?: string;
}

export interface AdminResetUsageInput {
  reason?: string;
}

export interface AdminResetUsageResult {
  ok: boolean;
  resetFeatures: number;
  resetAt: string;
}

export interface AdminSubscriptionActionResult {
  ok: boolean;
  status?: string;
  effectiveAt?: string | null;
  billingSource?: string;
  scheduledChange?: SubscriptionScheduledChangeResponse;
}