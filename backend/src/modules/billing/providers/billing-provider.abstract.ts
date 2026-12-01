import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Provider capability contracts — Phase 1A establishes the shape only.
 * Phase 2 implements the concrete Paddle sync (create/update/archive product &
 * price, store the returned provider ids on PlanPrice/PlanProvider mappings).
 * Later phases implement checkout/subscription lifecycle on top of these same
 * contracts.
 *
 * The rest of the application must depend on this abstraction (and the
 * ProviderRegistryService) — never on provider-specific classes directly.
 *
 * Phase 2 contract additions:
 *   - capabilities(): what the provider supports today.
 *   - getProduct()/getPrice(): reconciliation reads (null when the provider
 *     object no longer exists).
 *   - verifyWebhookSignature()/parseWebhook(): signature verification +
 *     normalized webhook event, both provider-specific.
 *   - configuration: every operation receives the provider environment (mode)
 *     so the provider can build its own client from environment variables per
 *     call. Credentials live in env vars only — they are never stored in the
 *     database and never leave the backend.
 */

export interface ProviderConfiguration {
  environment?: string;
  [key: string]: unknown;
}

export interface ProviderCapabilities {
  products: boolean;
  prices: boolean;
  trials: boolean;
  subscriptions: boolean;
  proration: boolean;
  webhooks: boolean;
}

export interface ProviderProductInput {
  name: string;
  description?: string;
  organizationType: string;
  /** App-side entity id, stored in provider custom_data for reconciliation. */
  externalId?: string;
}

export interface ProviderProductResult {
  providerProductId: string;
}

/** Read snapshot of a provider product (reconciliation). */
export interface ProviderProductSnapshot {
  providerProductId: string;
  name: string;
  status: string;
  data: Record<string, unknown>;
}

export interface ProviderPriceInput {
  providerProductId: string;
  currency: string;
  amount: number; // minor units
  billingInterval: string;
  billingIntervalCount: number;
  description?: string;
  /** App-side entity id, stored in provider custom_data for reconciliation. */
  externalId?: string;
}

export interface ProviderPriceResult {
  providerPriceId: string;
}

/** Read snapshot of a provider price (reconciliation). */
export interface ProviderPriceSnapshot {
  providerPriceId: string;
  providerProductId: string;
  currency: string;
  amount: number; // minor units
  billingInterval: string;
  billingIntervalCount: number;
  status: string;
  data: Record<string, unknown>;
}

/**
 * Organization-level customer mapping (Phase 3.1). `externalId` is the app-side
 * organization id, stored in provider custom_data so a lost local mapping can
 * be reconciled instead of creating a duplicate provider customer.
 */
export interface ProviderCustomerInput {
  organizationId: string;
  email: string;
  name?: string;
  externalId?: string;
}

export interface ProviderCustomerResult {
  providerCustomerId: string;
}

/** Read snapshot of a provider customer (reconciliation). */
export interface ProviderCustomerSnapshot {
  providerCustomerId: string;
  email: string;
  name: string | null;
  status: string;
  data: Record<string, unknown>;
}

export interface ProviderCheckoutInput {
  planId: string;
  providerProductId: string;
  providerPriceId: string;
  customerId?: string;
  successUrl?: string;
  cancelUrl?: string;
  /** App-side identifiers persisted in provider custom_data so subscription
   *  webhooks can reconcile back to the local organization/plan/price even if
   *  the transaction object is not matched by customer or product. */
  appOrganizationId?: string;
  appPlanId?: string;
  appPriceId?: string;
  /** Price snapshot used to build a non-catalog price when `trial` is set. */
  currency?: string;
  amount?: number;
  billingInterval?: string;
  billingIntervalCount?: number;
  /**
   * Optional trial applied to the checkout (e.g. 14 days). When present the
   * provider builds the checkout so the resulting subscription starts in a
   * trialing state — Paddle runs the trial, the app only mirrors it.
   */
  trial?: { duration: number; durationUnit: string };
}

export interface ProviderCheckoutResult {
  checkoutUrl: string;
  /** Provider-side checkout/transaction id (e.g. `txn_...`), when available. */
  checkoutId?: string;
}

export interface ProviderSubscriptionResult {
  subscriptionId: string;
  status: string;
  /** Provider-reported scheduled change created by the operation (e.g. a
   *  pending cancellation effective at the next billing period). */
  scheduledChange?: {
    action?: string;
    effectiveAt?: string | null;
    resumeAt?: string | null;
  } | null;
}

/**
 * Full provider subscription snapshot used by admin reconciliation. `data`
 * carries the provider's native subscription object shaped like the `data` of
 * a `subscription.*` webhook, so it can be replayed through the local event
 * processor to repair a row whose webhook was lost.
 */
export interface ProviderSubscriptionSnapshot {
  subscriptionId: string;
  status: string;
  data: Record<string, unknown>;
}

/** Minimal reference to a provider subscription under a customer. */
export interface ProviderSubscriptionReference {
  subscriptionId: string;
}

export interface ProviderSubscriptionChangeInput {
  subscriptionId: string;
  providerPriceId?: string;
  quantity?: number;
  /**
   * Provider-side scheduled change to apply on the next billing period
   * (e.g. `{ action: 'pause', effectiveFrom: 'next_billing_period' }`).
   */
  scheduledChange?: {
    action?: string;
    effectiveFrom?: string;
    resumeAt?: string | null;
  } | null;
}

/** How a subscription cancel applies (provider-specific, e.g. Paddle
 *  `next_billing_period` vs `immediately`). */
export interface ProviderSubscriptionCancelInput {
  subscriptionId: string;
  reason?: string;
  effectiveFrom?: string;
}

export interface ProviderPreviewInput {
  subscriptionId: string;
  providerPriceId?: string;
  quantity?: number;
}

export interface ProviderPreviewResult {
  proratedAmount: number;
  currency: string;
  /** Direction of the proration: immediate charge, credit, or none. */
  action?: 'charge' | 'credit' | 'none';
  /** Provider-side next billing date after the change, when available. */
  nextBilledAt?: string | null;
}

export interface ProviderTrialInput {
  providerProductId: string;
  providerPriceId: string;
  duration: number;
  durationUnit: string;
  customerId?: string;
}

export interface ProviderTrialResult {
  trialId: string;
}

/** Normalized webhook event exposed by providers. */
export interface ProviderWebhookEvent {
  eventId: string;
  eventType: string;
  occurredAt: Date | null;
  data: unknown;
}

/** Raw webhook context handed to a provider for verification/parsing. */
export interface ProviderWebhookContext {
  payload: unknown;
  rawBody?: string | Buffer;
  signature?: string;
}

/** Thrown by capability methods that are not yet implemented by the provider. */
export class ProviderOperationNotImplemented extends HttpException {
  constructor(providerKey: string, operation: string) {
    super(
      `Billing provider "${providerKey}" has not implemented "${operation}" yet`,
      HttpStatus.NOT_IMPLEMENTED,
    );
  }
}

export abstract class BillingProvider {
  abstract readonly providerKey: string;
  abstract readonly displayName: string;

  /** What this provider can actually do today. */
  abstract readonly capabilities: ProviderCapabilities;

  /** Whether enough credentials exist (env-based) to talk to the provider. */
  abstract isConfigured(configuration?: ProviderConfiguration): boolean;

  // ── Product lifecycle ────────────────────────────────────────────────────
  abstract createProduct(
    input: ProviderProductInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderProductResult>;
  abstract updateProduct(
    providerProductId: string,
    input: Partial<ProviderProductInput>,
    configuration?: ProviderConfiguration,
  ): Promise<void>;
  abstract archiveProduct(
    providerProductId: string,
    configuration?: ProviderConfiguration,
  ): Promise<void>;
  abstract getProduct(
    providerProductId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderProductSnapshot | null>;

  /**
   * Optional reconciliation: locate a product by its app-side external id
   * (stored in provider custom_data). Used to recover a lost local mapping
   * instead of creating a duplicate on the provider. Providers that cannot
   * support this leave the hook undefined.
   */
  findProductByExternalId?: (
    externalId: string,
    configuration?: ProviderConfiguration,
  ) => Promise<ProviderProductSnapshot | null>;

  // ── Price lifecycle ──────────────────────────────────────────────────────
  abstract createPrice(
    input: ProviderPriceInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderPriceResult>;
  abstract updatePrice(
    providerPriceId: string,
    input: Partial<ProviderPriceInput>,
    configuration?: ProviderConfiguration,
  ): Promise<void>;
  abstract archivePrice(
    providerPriceId: string,
    configuration?: ProviderConfiguration,
  ): Promise<void>;
  abstract getPrice(
    providerPriceId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderPriceSnapshot | null>;

  /**
   * Optional reconciliation: locate a price by its app-side external id under
   * a given provider product (stored in provider custom_data). Providers that
   * cannot support this leave the hook undefined.
   */
  findPriceByExternalId?: (
    providerProductId: string,
    externalId: string,
    configuration?: ProviderConfiguration,
  ) => Promise<ProviderPriceSnapshot | null>;

  // ── Customer lifecycle (Phase 3.1) ────────────────────────────────────────
  abstract createCustomer(
    input: ProviderCustomerInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderCustomerResult>;
  abstract getCustomer(
    customerId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderCustomerSnapshot | null>;

  /**
   * Optional reconciliation: locate a customer by its app-side external id
   * (organization id, stored in provider custom_data). Used to recover a lost
   * local mapping instead of creating a duplicate customer.
   */
  findCustomerByExternalId?: (
    externalId: string,
    configuration?: ProviderConfiguration,
  ) => Promise<ProviderCustomerSnapshot | null>;

  // ── Checkout / subscription lifecycle ────────────────────────────────────
  abstract createCheckout(
    input: ProviderCheckoutInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderCheckoutResult>;
  abstract getSubscription(
    subscriptionId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult>;

  /**
   * Optional: full provider subscription snapshot for admin reconciliation.
   * Providers that cannot return the native subscription object leave this
   * hook undefined.
   */
  fetchSubscription?: (
    subscriptionId: string,
    configuration?: ProviderConfiguration,
  ) => Promise<ProviderSubscriptionSnapshot | null>;

  /**
   * Optional: list a customer's provider subscriptions (newest first). Used to
   * reconcile a pending checkout whose confirmation webhook was lost — if a
   * subscription exists on the provider, it can be replayed locally.
   */
  listSubscriptions?: (
    customerId: string,
    configuration?: ProviderConfiguration,
  ) => Promise<ProviderSubscriptionReference[]>;
  abstract updateSubscription(
    input: ProviderSubscriptionChangeInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult>;
  abstract cancelSubscription(
    input: ProviderSubscriptionCancelInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult>;
  abstract resumeSubscription(
    input: { subscriptionId: string; effectiveFrom?: string },
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult>;
  abstract previewSubscriptionChange(
    input: ProviderPreviewInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderPreviewResult>;

  // ── Trials ───────────────────────────────────────────────────────────────
  abstract createTrial(
    input: ProviderTrialInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderTrialResult>;

  // ── Webhooks ─────────────────────────────────────────────────────────────
  /** Verify the signature of an incoming webhook. Never trust unverified input. */
  abstract verifyWebhookSignature(
    context: ProviderWebhookContext,
    configuration?: ProviderConfiguration,
  ): Promise<boolean>;

  /** Parse and normalize a verified webhook payload into a provider event. */
  abstract parseWebhook(
    context: ProviderWebhookContext,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderWebhookEvent | null>;
}

/** Shared guard for Phase-2-bound methods so stubs stay explicit. */
export function notImplementable(
  providerKey: string,
  operation: string,
): never {
  throw new ProviderOperationNotImplemented(providerKey, operation);
}
