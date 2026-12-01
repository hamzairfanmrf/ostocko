import type {
  Feature,
  OrganizationSubscription,
  PlanPrice,
  PlanTrial,
} from '@db';

export interface ProviderResponse {
  id: string;
  name: string;
  description: string | null;
  providerKey: string;
  environment: string;
  status: string;
  isDefault: boolean;
  /** Whether the provider's env-based credentials exist for this environment. */
  configured: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toProviderResponse(
  provider: {
    id: string;
    name: string;
    description: string | null;
    providerKey: string;
    environment: string;
    status: string;
    isDefault: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  configured = false,
): ProviderResponse {
  return {
    id: provider.id,
    name: provider.name,
    description: provider.description ?? null,
    providerKey: provider.providerKey,
    environment: provider.environment,
    status: provider.status,
    isDefault: provider.isDefault,
    configured,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt,
  };
}

export interface ProviderSummary {
  id: string;
  name: string;
  providerKey: string;
}

export function toProviderSummary(provider: {
  id: string;
  name: string;
  providerKey: string;
}): ProviderSummary {
  return {
    id: provider.id,
    name: provider.name,
    providerKey: provider.providerKey,
  };
}

export interface ProviderEventResponse {
  id: string;
  providerId: string;
  providerEventId: string;
  eventType: string;
  status: string;
  error: string | null;
  receivedAt: Date;
  processedAt: Date | null;
  payload: unknown;
}

export function toProviderEventResponse(event: {
  id: string;
  providerId: string;
  providerEventId: string;
  eventType: string;
  status: string;
  error: string | null;
  receivedAt: Date;
  processedAt: Date | null;
  payload: unknown;
}): ProviderEventResponse {
  return {
    id: event.id,
    providerId: event.providerId,
    providerEventId: event.providerEventId,
    eventType: event.eventType,
    status: event.status,
    error: event.error ?? null,
    receivedAt: event.receivedAt,
    processedAt: event.processedAt ?? null,
    payload: event.payload,
  };
}

export interface ProviderMappingResponse {
  id: string;
  providerId: string;
  providerKey: string;
  providerName: string;
  providerProductId: string | null;
  syncStatus: string;
  lastSyncedAt: Date | null;
  lastSyncError: string | null;
}

export function toProviderMappingResponse(mapping: {
  id: string;
  providerId: string;
  providerProductId: string | null;
  syncStatus: string;
  lastSyncedAt: Date | null;
  lastSyncError: string | null;
  provider?: { id: string; name: string; providerKey: string } | null;
}): ProviderMappingResponse {
  return {
    id: mapping.id,
    providerId: mapping.providerId,
    providerKey: mapping.provider?.providerKey ?? '',
    providerName: mapping.provider?.name ?? '',
    providerProductId: mapping.providerProductId,
    syncStatus: mapping.syncStatus,
    lastSyncedAt: mapping.lastSyncedAt,
    lastSyncError: mapping.lastSyncError,
  };
}

export interface PlanPriceResponse {
  id: string;
  currency: string;
  amount: number;
  billingInterval: string;
  billingIntervalCount: number;
  status: string;
  providerPriceId: string | null;
  syncStatus: string;
  lastSyncedAt: Date | null;
  lastSyncError: string | null;
  provider: ProviderSummary | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toPlanPriceResponse(
  price: PlanPrice & {
    provider?: { id: string; name: string; providerKey: string } | null;
  },
): PlanPriceResponse {
  return {
    id: price.id,
    currency: price.currency,
    amount: price.amount,
    billingInterval: price.billingInterval,
    billingIntervalCount: price.billingIntervalCount,
    status: price.status,
    providerPriceId: price.providerPriceId,
    syncStatus: price.syncStatus,
    lastSyncedAt: price.lastSyncedAt,
    lastSyncError: price.lastSyncError,
    provider: price.provider ? toProviderSummary(price.provider) : null,
    createdAt: price.createdAt,
    updatedAt: price.updatedAt,
  };
}

export interface PlanResponse {
  id: string;
  name: string;
  description: string | null;
  organizationType: string;
  status: string;
  displayOrder: number;
  allowTrial: boolean;
  trialDuration: number | null;
  trialDurationUnit: string | null;
  label: string | null;
  prices: PlanPriceResponse[];
  providers: ProviderMappingResponse[];
  createdAt: Date;
  updatedAt: Date;
}

export function toPlanResponse(
  plan: Record<string, unknown> & {
    id: string;
    name: string;
    description: string | null;
    organizationType: string;
    status: string;
    displayOrder: number;
    allowTrial?: boolean;
    trialDuration?: number | null;
    trialDurationUnit?: string | null;
    label?: string | null;
    createdAt: Date;
    updatedAt: Date;
    prices?: Array<
      PlanPrice & {
        provider?: { id: string; name: string; providerKey: string } | null;
      }
    >;
    providerMappings?: Array<{
      id: string;
      providerId: string;
      providerProductId: string | null;
      syncStatus: string;
      lastSyncedAt: Date | null;
      lastSyncError: string | null;
      provider?: { id: string; name: string; providerKey: string } | null;
    }>;
  },
): PlanResponse {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    organizationType: plan.organizationType,
    status: plan.status,
    displayOrder: plan.displayOrder,
    allowTrial: plan.allowTrial ?? false,
    trialDuration: plan.trialDuration ?? null,
    trialDurationUnit: plan.trialDurationUnit ?? null,
    label: plan.label ?? null,
    prices: (plan.prices ?? []).map(toPlanPriceResponse),
    providers: (plan.providerMappings ?? []).map(toProviderMappingResponse),
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}

export interface FeatureResponse {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: string;
  supportsLimit: boolean;
  /** Org types this feature is available for. Drives filtering on the frontend. */
  applicableOrgTypes: string[];
  createdAt: Date;
  updatedAt: Date;
}

export function toFeatureResponse(feature: Feature): FeatureResponse {
  return {
    id: feature.id,
    key: feature.key,
    name: feature.name,
    description: feature.description,
    status: feature.status,
    supportsLimit: feature.supportsLimit,
    applicableOrgTypes: feature.applicableOrgTypes ?? [],
    createdAt: feature.createdAt,
    updatedAt: feature.updatedAt,
  };
}

export interface PlanFeatureResponse {
  planId: string;
  featureId: string;
  featureKey: string;
  featureName: string;
  /** null = unlimited (only meaningful when feature.supportsLimit=true) */
  limit: number | null;
}

export function toPlanFeatureResponse(planFeature: {
  planId: string;
  featureId: string;
  limit: number | null;
  feature?: { key: string; name: string } | null;
}): PlanFeatureResponse {
  return {
    planId: planFeature.planId,
    featureId: planFeature.featureId,
    featureKey: planFeature.feature?.key ?? '',
    featureName: planFeature.feature?.name ?? '',
    limit: planFeature.limit ?? null,
  };
}

export interface PlanTrialResponse {
  id: string;
  planId: string;
  name: string;
  duration: number;
  durationUnit: string;
  status: string;
  priority: number;
  createdAt: Date;
  updatedAt: Date;
}

export function toPlanTrialResponse(trial: PlanTrial): PlanTrialResponse {
  return {
    id: trial.id,
    planId: trial.planId,
    name: trial.name,
    duration: trial.duration,
    durationUnit: trial.durationUnit,
    status: trial.status,
    priority: trial.priority,
    createdAt: trial.createdAt,
    updatedAt: trial.updatedAt,
  };
}

// ── Organization billing (Phase 3.1) ───────────────────────────────────────

export interface OrgPricingPrice {
  id: string;
  currency: string;
  amount: number;
  billingInterval: string;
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
  organizationType: string;
  allowTrial: boolean;
  trialDuration: number | null;
  trialDurationUnit: string | null;
  label: string | null;
  prices: OrgPricingPrice[];
  features: OrgPricingFeature[];
}

/** Org-facing pricing list: active plans with their active, provider-synced prices + feature entitlements. */
export function toOrgPricingPlanResponse(plan: {
  id: string;
  name: string;
  description: string | null;
  displayOrder: number;
  organizationType?: string;
  allowTrial?: boolean;
  trialDuration?: number | null;
  trialDurationUnit?: string | null;
  label?: string | null;
  prices?: Array<{
    id: string;
    currency: string;
    amount: number;
    billingInterval: string;
    billingIntervalCount: number;
    status: string;
    providerPriceId: string | null;
  }>;
  features?: Array<{
    limit: number | null;
    feature: { key: string; name: string };
  }>;
}): OrgPricingPlanResponse {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    displayOrder: plan.displayOrder,
    organizationType:
      (plan as { organizationType?: string }).organizationType ?? 'PHARMACY',
    allowTrial: plan.allowTrial ?? false,
    trialDuration: plan.trialDuration ?? null,
    trialDurationUnit: plan.trialDurationUnit ?? null,
    label: plan.label ?? null,
    prices: (plan.prices ?? [])
      .filter((price) => price.status === 'ACTIVE')
      .map((price) => ({
        id: price.id,
        currency: price.currency,
        amount: price.amount,
        billingInterval: price.billingInterval,
        billingIntervalCount: price.billingIntervalCount,
        providerPriceId: price.providerPriceId,
      })),
    features: (plan.features ?? []).map((pf) => ({
      featureKey: pf.feature.key,
      featureName: pf.feature.name,
      limit: pf.limit ?? null,
    })),
  };
}

export interface OrganizationSubscriptionResponse {
  id: string;
  status: string;
  billingSource: string;
  providerStatus: string | null;
  providerSubscriptionId: string | null;
  planId: string;
  planName: string;
  planPriceId: string;
  currency: string;
  amount: number;
  billingInterval: string;
  billingIntervalCount: number;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  startedAt: Date | null;
  firstBilledAt: Date | null;
  nextBilledAt: Date | null;
  canceledAt: Date | null;
  trialStart: Date | null;
  trialEnd: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toOrganizationSubscriptionResponse(
  subscription: OrganizationSubscription & { plan?: { name: string } | null },
): OrganizationSubscriptionResponse {
  return {
    id: subscription.id,
    status: subscription.status,
    billingSource: subscription.billingSource,
    providerStatus: subscription.providerStatus,
    providerSubscriptionId: subscription.providerSubscriptionId,
    planId: subscription.planId,
    planName: subscription.plan?.name ?? '',
    planPriceId: subscription.planPriceId,
    currency: subscription.currency,
    amount: subscription.amount,
    billingInterval: subscription.billingInterval,
    billingIntervalCount: subscription.billingIntervalCount,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    startedAt: subscription.startedAt,
    firstBilledAt: subscription.firstBilledAt,
    nextBilledAt: subscription.nextBilledAt,
    canceledAt: subscription.canceledAt,
    trialStart: subscription.trialStart,
    trialEnd: subscription.trialEnd,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}

// ── Pending checkout (Phase 3.4) ───────────────────────────────────────────

export interface PendingCheckoutResponse {
  id: string;
  planId: string;
  planName: string;
  planPriceId: string;
  checkoutId: string | null;
  status: string;
  expiresAt: Date;
  createdAt: Date;
}

export function toPendingCheckoutResponse(intent: {
  id: string;
  planId: string;
  planPriceId: string;
  checkoutId: string | null;
  status: string;
  expiresAt: Date;
  createdAt: Date;
  plan?: { name: string } | null;
}): PendingCheckoutResponse {
  return {
    id: intent.id,
    planId: intent.planId,
    planName: intent.plan?.name ?? '',
    planPriceId: intent.planPriceId,
    checkoutId: intent.checkoutId,
    status: intent.status,
    expiresAt: intent.expiresAt,
    createdAt: intent.createdAt,
  };
}

// ── Admin subscription management (Phase 3.3) ───────────────────────────────

export interface AdminPendingIntentResponse {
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
  expiresAt: Date;
  createdAt: Date;
}

export function toAdminPendingIntentResponse(intent: {
  id: string;
  organizationId: string;
  planId: string;
  planPriceId: string;
  providerId: string;
  checkoutId: string | null;
  status: string;
  expiresAt: Date;
  createdAt: Date;
  organization?: { name: string } | null;
  plan?: { name: string } | null;
  provider?: { name: string } | null;
}): AdminPendingIntentResponse {
  return {
    id: intent.id,
    organizationId: intent.organizationId,
    organizationName: intent.organization?.name ?? '',
    planId: intent.planId,
    planName: intent.plan?.name ?? '',
    planPriceId: intent.planPriceId,
    providerId: intent.providerId,
    providerName: intent.provider?.name ?? '',
    checkoutId: intent.checkoutId,
    status: intent.status,
    expiresAt: intent.expiresAt,
    createdAt: intent.createdAt,
  };
}

// ── Subscription management (Phase 3.2) ────────────────────────────────────

export interface SubscriptionScheduledChangeResponse {
  id: string;
  changeType: string;
  status: string;
  targetPlanId: string | null;
  targetPlanPriceId: string | null;
  effectiveAt: Date | null;
  providerStatus: string | null;
  reason: string | null;
  createdAt: Date;
}

export function toSubscriptionScheduledChangeResponse(change: {
  id: string;
  changeType: string;
  status: string;
  targetPlanId: string | null;
  targetPlanPriceId: string | null;
  effectiveAt: Date | null;
  providerStatus: string | null;
  reason: string | null;
  createdAt: Date;
}): SubscriptionScheduledChangeResponse {
  return {
    id: change.id,
    changeType: change.changeType,
    status: change.status,
    targetPlanId: change.targetPlanId,
    targetPlanPriceId: change.targetPlanPriceId,
    effectiveAt: change.effectiveAt,
    providerStatus: change.providerStatus,
    reason: change.reason,
    createdAt: change.createdAt,
  };
}

export interface SubscriptionHistoryResponse {
  id: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string;
  fromPlanId: string | null;
  toPlanId: string | null;
  fromPlanPriceId: string | null;
  toPlanPriceId: string | null;
  /** Resolved plan names so the log can render readable from/to lines. */
  fromPlanName: string | null;
  toPlanName: string | null;
  amount: number | null;
  currency: string | null;
  /** Dates surfaced from the raw provider payload (e.g. startedAt, nextBilledAt). */
  startedAt: string | null;
  nextBilledAt: string | null;
  providerEventId: string | null;
  /** Billing email captured in the provider payload (who initiated the change). */
  billingEmail: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  occurredAt: Date;
}

export function toSubscriptionHistoryResponse(
  history: {
    id: string;
    eventType: string;
    fromStatus: string | null;
    toStatus: string;
    fromPlanId: string | null;
    toPlanId: string | null;
    fromPlanPriceId: string | null;
    toPlanPriceId: string | null;
    amount: number | null;
    currency: string | null;
    providerEventId: string | null;
    metadata: unknown;
    occurredAt: Date;
  },
  planNames?: Map<string, string>,
): SubscriptionHistoryResponse {
  const metadata = asRecord(history.metadata);
  const billingPeriod = asRecord(metadata.currentBillingPeriod);
  const periodStart = billingPeriod.startsAt ?? billingPeriod.start;
  const periodEnd = billingPeriod.endsAt ?? billingPeriod.end;
  return {
    id: history.id,
    eventType: history.eventType,
    fromStatus: history.fromStatus,
    toStatus: history.toStatus,
    fromPlanId: history.fromPlanId,
    toPlanId: history.toPlanId,
    fromPlanPriceId: history.fromPlanPriceId,
    toPlanPriceId: history.toPlanPriceId,
    fromPlanName: history.fromPlanId
      ? (planNames?.get(history.fromPlanId) ?? null)
      : null,
    toPlanName: history.toPlanId
      ? (planNames?.get(history.toPlanId) ?? null)
      : null,
    amount: history.amount,
    currency: history.currency,
    startedAt: isoOf(metadata.startedAt),
    nextBilledAt: isoOf(metadata.nextBilledAt),
    providerEventId: history.providerEventId,
    billingEmail: emailOf(metadata.billingDetails),
    currentPeriodStart: isoOf(periodStart),
    currentPeriodEnd: isoOf(periodEnd),
    occurredAt: history.occurredAt,
  };
}

function emailOf(billingDetails: unknown): string | null {
  const details = asRecord(billingDetails);
  const email = details.email;
  if (typeof email === 'string' && email.length > 0) return email;
  return str(asRecord(email).email);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function str(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number') return String(value);
  return null;
}

function isoOf(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : value;
}
