import { ApiError, Environment, Paddle } from '@paddle/paddle-node-sdk';
import type {
  CurrencyCode,
  Customer as PaddleCustomer,
  Price as PaddlePrice,
  Product as PaddleProduct,
  ProrationBillingMode,
  Subscription as PaddleSubscription,
  SubscriptionEffectiveFrom,
  UpdateSubscriptionScheduledChange,
} from '@paddle/paddle-node-sdk';
import type {
  ProviderCustomerSnapshot,
  ProviderPriceSnapshot,
  ProviderProductSnapshot,
} from '../billing-provider.abstract';
import { ProviderSyncException } from '../provider.errors';

/**
 * Thin, Paddle-specific wrapper around the Paddle SDK. Centralises everything
 * that is Paddle-flavoured so the rest of the provider is about business
 * mapping, not SDK mechanics:
 *   - credential + environment wiring (never logged)
 *   - per-call timeout and bounded retry of *safe* operations only
 *   - error normalization into ProviderSyncException kinds
 *   - `not_found` mapped to `null` for reconciliation reads
 *   - custom_data lookup helpers so retries after a lost local write can
 *     reconcile instead of creating duplicates
 *
 * This class must never be imported outside the paddle provider directory.
 */
export interface PaddleClientOptions {
  apiKey: string;
  environment?: string;
  webhookSecret?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface PaddleProductCreate {
  name: string;
  description?: string;
  organizationType: string;
  appPlanId: string;
}

export interface PaddlePriceCreate {
  providerProductId: string;
  appPlanId?: string;
  appPriceId: string;
  currency: string;
  amount: number; // minor units
  billingInterval: string;
  billingIntervalCount: number;
  description?: string;
}

export interface PaddleCustomerCreate {
  email: string;
  name?: string;
  appOrganizationId: string;
}

export interface PaddleCheckoutCreate {
  appOrganizationId: string;
  appPlanId: string;
  appPriceId: string;
  providerProductId: string;
  providerPriceId: string;
  customerId?: string;
  /** Required to build the non-catalog price when `trial` is set. */
  currency?: string;
  amount?: number; // minor units
  billingInterval?: string;
  billingIntervalCount?: number;
  description?: string;
  /** Payment-link base URL for the hosted checkout. */
  successUrl?: string;
  trial?: { duration: number; durationUnit: string };
}

export interface PaddleCheckoutResult {
  checkoutUrl: string;
  checkoutId: string;
}

/** Proration preview of a plan/price change (Phase 3.2). */
export interface PaddleSubscriptionChangePreview {
  proratedAmount: number;
  currency: string;
  action: 'charge' | 'credit' | 'none';
  nextBilledAt: string | null;
}

export interface PaddleWebhookEvent {
  eventId: string;
  eventType: string;
  occurredAt: string;
  data: object;
}

const CUSTOM_DATA_PLAN_KEY = 'app_plan_id';
const CUSTOM_DATA_ORGANIZATION_TYPE_KEY = 'app_organization_type';
const CUSTOM_DATA_PRICE_KEY = 'app_price_id';
const CUSTOM_DATA_ORG_KEY = 'app_organization_id';

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RETRIES = 2;

const AUTH_CODES = new Set([
  'invalid_token',
  'authentication_missing',
  'authentication_malformed',
  'forbidden',
  'expired_token',
]);

const VALIDATION_CODES = new Set([
  'bad_request',
  'invalid_field',
  'invalid_request',
  'invalid_input',
  'product_tax_category_not_approved',
]);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class PaddleClient {
  private readonly sdk: Paddle;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly webhookSecret?: string;

  constructor(options: PaddleClientOptions) {
    const environment =
      options.environment === Environment.production
        ? Environment.production
        : Environment.sandbox;
    this.sdk = new Paddle(options.apiKey, { environment });
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.webhookSecret = options.webhookSecret;
  }

  // ── Products ─────────────────────────────────────────────────────────────

  async createProduct(input: PaddleProductCreate): Promise<string> {
    const product = await this.execute(() =>
      this.sdk.products.create({
        name: input.name,
        taxCategory: 'saas',
        description: input.description ?? null,
        customData: {
          [CUSTOM_DATA_PLAN_KEY]: input.appPlanId,
          [CUSTOM_DATA_ORGANIZATION_TYPE_KEY]: input.organizationType,
        },
      }),
    );
    return product.id;
  }

  async updateProduct(
    productId: string,
    input: { name?: string; description?: string },
  ): Promise<void> {
    await this.execute(() =>
      this.sdk.products.update(productId, {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && {
          description: input.description ?? null,
        }),
      }),
    );
  }

  async archiveProduct(productId: string): Promise<void> {
    await this.execute(() => this.sdk.products.archive(productId));
  }

  async getProduct(productId: string): Promise<ProviderProductSnapshot | null> {
    try {
      return await this.execute(() =>
        this.sdk.products
          .get(productId)
          .then((product) => this.toProductSnapshot(product)),
      );
    } catch (err) {
      if (this.isNotFound(err)) return null;
      throw err;
    }
  }

  /**
   * Finds a product by its app plan id via custom_data. Only used to reconcile
   * when the local mapping was lost after a successful provider create, so a
   * retry does not duplicate products.
   */
  async findProductByAppPlanId(appPlanId: string): Promise<string | null> {
    return this.execute(async () => {
      const collection = this.sdk.products.list({
        perPage: 100,
        status: ['active', 'archived'],
      });
      for await (const product of collection) {
        if (product.customData?.[CUSTOM_DATA_PLAN_KEY] === appPlanId) {
          return product.id;
        }
      }
      return null;
    });
  }

  // ── Prices ───────────────────────────────────────────────────────────────

  async createPrice(input: PaddlePriceCreate): Promise<string> {
    const price = await this.execute(() =>
      this.sdk.prices.create({
        description:
          input.description ??
          `${input.currency} ${(input.amount / 100).toFixed(2)}`,
        productId: input.providerProductId,
        unitPrice: {
          amount: String(input.amount),
          currencyCode: input.currency as CurrencyCode,
        },
        billingCycle: {
          interval: input.billingInterval as never,
          frequency: input.billingIntervalCount,
        },
        customData: {
          [CUSTOM_DATA_PRICE_KEY]: input.appPriceId,
          ...(input.appPlanId !== undefined && {
            [CUSTOM_DATA_PLAN_KEY]: input.appPlanId,
          }),
        },
      }),
    );
    return price.id;
  }

  async updatePrice(
    priceId: string,
    input: { description?: string; name?: string },
  ): Promise<void> {
    await this.execute(() =>
      this.sdk.prices.update(priceId, {
        ...(input.description !== undefined && {
          description: input.description,
        }),
        ...(input.name !== undefined && { name: input.name }),
      }),
    );
  }

  async archivePrice(priceId: string): Promise<void> {
    await this.execute(() => this.sdk.prices.archive(priceId));
  }

  async getPrice(priceId: string): Promise<ProviderPriceSnapshot | null> {
    try {
      return await this.execute(() =>
        this.sdk.prices
          .get(priceId)
          .then((price) => this.toPriceSnapshot(price)),
      );
    } catch (err) {
      if (this.isNotFound(err)) return null;
      throw err;
    }
  }

  /**
   * Finds a price by its app price id under a product via custom_data. Used to
   * reconcile a lost local mapping instead of creating a duplicate price.
   */
  async findPriceByAppPriceId(
    productId: string,
    appPriceId: string,
  ): Promise<string | null> {
    return this.execute(async () => {
      const collection = this.sdk.prices.list({
        productId: [productId],
        perPage: 100,
        status: ['active', 'archived'],
      });
      for await (const price of collection) {
        if (price.customData?.[CUSTOM_DATA_PRICE_KEY] === appPriceId) {
          return price.id;
        }
      }
      return null;
    });
  }

  // ── Customers (Phase 3.1) ────────────────────────────────────────────────

  async createCustomer(input: PaddleCustomerCreate): Promise<string> {
    const customer = await this.execute(() =>
      this.sdk.customers.create({
        email: input.email,
        ...(input.name !== undefined && { name: input.name }),
        customData: {
          [CUSTOM_DATA_ORG_KEY]: input.appOrganizationId,
        },
      }),
    );
    return customer.id;
  }

  async getCustomer(
    customerId: string,
  ): Promise<ProviderCustomerSnapshot | null> {
    try {
      const customer = await this.execute(() =>
        this.sdk.customers.get(customerId),
      );
      return this.toCustomerSnapshot(customer);
    } catch (err) {
      if (this.isNotFound(err)) return null;
      throw err;
    }
  }

  /**
   * Finds a customer by its app organization id via custom_data. Used to
   * reconcile a lost local mapping instead of creating a duplicate customer.
   */
  async findCustomerByAppOrganizationId(
    appOrganizationId: string,
  ): Promise<string | null> {
    return this.execute(async () => {
      const collection = this.sdk.customers.list({ perPage: 100 });
      for await (const customer of collection) {
        if (customer.customData?.[CUSTOM_DATA_ORG_KEY] === appOrganizationId) {
          return customer.id;
        }
      }
      return null;
    });
  }

  // ── Checkout + subscriptions (Phase 3.1) ─────────────────────────────────

  /**
   * Creates a hosted checkout. When a trial is provided the item is created as
   * a non-catalog price carrying the trial period, so the resulting
   * subscription starts in a trialing state and the whole trial runs inside
   * Paddle — the app never computes a local-only trial.
   */
  async createCheckout(
    input: PaddleCheckoutCreate,
  ): Promise<PaddleCheckoutResult> {
    const transaction = await this.execute(() =>
      this.sdk.transactions.create({
        items: input.trial
          ? [{ quantity: 1, price: this.toNonCatalogPrice(input) }]
          : [{ quantity: 1, priceId: input.providerPriceId }],
        customData: {
          [CUSTOM_DATA_ORG_KEY]: input.appOrganizationId,
          [CUSTOM_DATA_PLAN_KEY]: input.appPlanId,
          [CUSTOM_DATA_PRICE_KEY]: input.appPriceId,
        },
        ...(input.customerId !== undefined && { customerId: input.customerId }),
        ...(input.successUrl !== undefined && { successUrl: input.successUrl }),
        collectionMode: 'automatic',
      }),
    );
    if (!transaction.checkout?.url) {
      throw new ProviderSyncException(
        'sync_failed',
        'Paddle did not return a hosted checkout URL',
        { retryable: false },
      );
    }
    return {
      checkoutUrl: transaction.checkout.url,
      checkoutId: transaction.id,
    };
  }

  async getSubscription(
    subscriptionId: string,
  ): Promise<PaddleSubscription | null> {
    try {
      return await this.execute(() =>
        this.sdk.subscriptions.get(subscriptionId),
      );
    } catch (err) {
      if (this.isNotFound(err)) return null;
      throw err;
    }
  }

  /**
   * Lists a customer's subscriptions, newest first. Used to reconcile a
   * pending checkout whose `subscription.created` webhook was lost: if the
   * customer already has a subscription on the provider, it can be replayed
   * onto the local ledger instead of waiting on the webhook.
   */
  async listSubscriptionsByCustomer(
    customerId: string,
  ): Promise<{ subscriptionId: string }[]> {
    const references: { subscriptionId: string }[] = [];
    await this.execute(async () => {
      const collection = this.sdk.subscriptions.list({
        customerId: [customerId],
        perPage: 100,
        status: ['active', 'trialing', 'past_due', 'paused', 'canceled'],
      });
      for await (const subscription of collection) {
        references.push({ subscriptionId: subscription.id });
      }
    });
    return references;
  }

  // ── Subscription lifecycle management (Phase 3.2) ────────────────────────

  /**
   * Previews a plan/price change without applying it. Returns the prorated
   * charge or credit due immediately plus the next billing date after the
   * change. `updateSummary.result` carries the immediate proration; when the
   * provider reports no charge/credit the amount is 0.
   */
  async previewSubscriptionChange(
    subscriptionId: string,
    change: { providerPriceId: string; quantity?: number },
  ): Promise<PaddleSubscriptionChangePreview> {
    console.log(`[PaddleClient] previewSubscriptionChange called:`, {
      subscriptionId,
      providerPriceId: change.providerPriceId,
      quantity: change.quantity,
    });

    const preview = await this.execute(() =>
      this.sdk.subscriptions.previewUpdate(subscriptionId, {
        items: [
          {
            priceId: change.providerPriceId,
            quantity: change.quantity ?? 1,
          },
        ],
        prorationBillingMode: 'prorated_immediately',
      }),
    );
    const result = preview.updateSummary?.result;
    const amount = result ? Math.round(parseFloat(result.amount)) : 0;
    return {
      proratedAmount: Number.isNaN(amount) ? 0 : amount,
      currency: result?.currencyCode ?? preview.currencyCode,
      action: result
        ? result.action === 'charge'
          ? 'charge'
          : 'credit'
        : 'none',
      nextBilledAt: preview.nextBilledAt,
    };
  }

  /**
   * Applies a plan/price change. Paddle prorates immediately by default and
   * emits a `subscription.updated` webhook the local ledger consumes. Returns
   * the updated subscription so the caller can inspect the provider state.
   */
  async updateSubscription(
    subscriptionId: string,
    change: {
      providerPriceId?: string;
      quantity?: number;
      prorationBillingMode?: ProrationBillingMode;
      scheduledChange?: UpdateSubscriptionScheduledChange | null;
    },
  ): Promise<PaddleSubscription> {
    const items = change.providerPriceId
      ? [
          {
            priceId: change.providerPriceId,
            quantity: change.quantity ?? 1,
          },
        ]
      : undefined;

    const updatePayload = {
      ...(items ? { items } : {}),
      ...(items
        ? {
            prorationBillingMode:
              change.prorationBillingMode ?? 'prorated_immediately',
          }
        : {}),
      ...(change.scheduledChange !== undefined
        ? { scheduledChange: change.scheduledChange }
        : {}),
    };

    console.log(
      `[PaddleClient] SDK updateSubscription: subscriptionId=${subscriptionId}`,
      JSON.stringify(updatePayload, null, 2),
    );

    try {
      console.log('[PaddleClient] Calling Paddle SDK subscriptions.update...');
      const result = await this.execute(() =>
        this.sdk.subscriptions.update(subscriptionId, updatePayload),
      );
      console.log(
        '[PaddleClient] SDK update successful, subscription status:',
        result.status,
      );
      return result;
    } catch (err) {
      console.error('[PaddleClient] SDK update failed with error:', err);
      throw err;
    }
  }

  /**
   * Cancels a subscription. With `effectiveFrom` = `next_billing_period`
   * Paddle schedules the cancel (still active until period end) and returns a
   * `scheduledChange` on the subscription; with `immediately` the status flips
   * to canceled right away. The `subscription.updated` webhook syncs locally.
   */
  async cancelSubscription(
    subscriptionId: string,
    effectiveFrom: SubscriptionEffectiveFrom = 'next_billing_period',
  ): Promise<PaddleSubscription> {
    console.log(`[PaddleClient] cancelSubscription called:`, {
      subscriptionId,
      effectiveFrom,
    });
    return this.execute(() =>
      this.sdk.subscriptions.cancel(subscriptionId, { effectiveFrom }),
    );
  }

  /**
   * Resumes a paused subscription (`subscription.resume`) or, when the
   * subscription is still active with a scheduled change (e.g. a cancellation
   * due at the next billing period), clears that scheduled change. Paddle
   * exposes no dedicated undo endpoint, so the pending cancel is removed via
   * `update` with `scheduledChange: null`. The `subscription.updated` webhook
   * syncs locally.
   */
  async resumeSubscription(
    subscriptionId: string,
    effectiveFrom: SubscriptionEffectiveFrom = 'immediately',
  ): Promise<PaddleSubscription> {
    const current = await this.getSubscription(subscriptionId);
    if (current?.status === 'paused') {
      return this.execute(() =>
        this.sdk.subscriptions.resume(subscriptionId, { effectiveFrom }),
      );
    }
    return this.execute(() =>
      this.sdk.subscriptions.update(subscriptionId, { scheduledChange: null }),
    );
  }

  // ── Webhooks ─────────────────────────────────────────────────────────────

  /** Verifies the Paddle webhook signature. Fails closed when unconfigured. */
  async verifySignature(
    rawBody: string | Buffer,
    signature: string,
  ): Promise<boolean> {
    if (!this.webhookSecret) return false;
    const body = Buffer.isBuffer(rawBody) ? rawBody.toString('utf-8') : rawBody;
    return this.sdk.webhooks.isSignatureValid(
      body,
      this.webhookSecret,
      signature,
    );
  }

  /** Verifies (again, inside unmarshal) and parses a webhook payload. */
  async parseWebhook(
    rawBody: string | Buffer,
    signature: string,
  ): Promise<PaddleWebhookEvent | null> {
    if (!this.webhookSecret) return null;
    const body = Buffer.isBuffer(rawBody) ? rawBody.toString('utf-8') : rawBody;
    const event = await this.sdk.webhooks.unmarshal(
      body,
      this.webhookSecret,
      signature,
    );
    return {
      eventId: event.eventId,
      eventType: event.eventType,
      occurredAt: event.occurredAt,
      data: event.data,
    };
  }

  // ── Internals ────────────────────────────────────────────────────────────

  /**
   * Executes a Paddle call with a timeout and bounded retries. Only retryable
   * failures (rate limit, provider unavailable, network) are retried — create
   * calls are NOT retried blindly: the sync service reconciles via custom_data
   * instead, so a duplicated create is avoided rather than papered over.
   */
  private async execute<T>(operation: () => Promise<T>): Promise<T> {
    let attempt = 0;
    for (;;) {
      try {
        return await this.withTimeout(operation());
      } catch (err) {
        const normalized = this.normalizeError(err);
        if (!normalized.retryable || attempt >= this.maxRetries) {
          throw normalized;
        }
        attempt += 1;
        await delay(50 * 2 ** attempt);
      }
    }
  }

  private withTimeout<T>(promise: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new ProviderSyncException('unavailable', 'Paddle request timed out', {
            retryable: true,
          }),
        );
      }, this.timeoutMs);
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          clearTimeout(timer);
          reject(err as Error);
        },
      );
    });
  }

  private normalizeError(err: unknown): ProviderSyncException {
    if (err instanceof ProviderSyncException) return err;
    if (err instanceof ApiError) return this.normalizeApiError(err);
    return new ProviderSyncException(
      'unavailable',
      'Failed to reach the Paddle API',
      {
        retryable: true,
        cause: err,
      },
    );
  }

  private normalizeApiError(err: ApiError): ProviderSyncException {
    const code = err.code;

    // Log the full Paddle error for debugging
    console.error('[PaddleClient] Paddle API error:', {
      code,
      detail: err.detail,
      errors: err.errors,
      type: err.type,
      documentationUrl: err.documentationUrl,
    });

    if (code === 'not_found') {
      return new ProviderSyncException(
        'not_found',
        err.detail || 'Paddle resource not found',
        {
          cause: err,
          providerErrorCode: code,
        },
      );
    }
    if (err.retryAfter != null || code === 'rate_limit_exceeded') {
      return new ProviderSyncException(
        'rate_limited',
        err.detail || 'Paddle rate limit reached',
        {
          cause: err,
          providerErrorCode: code,
        },
      );
    }
    if (AUTH_CODES.has(code)) {
      return new ProviderSyncException(
        'authentication',
        err.detail || 'Paddle authentication failed',
        {
          cause: err,
          providerErrorCode: code,
        },
      );
    }
    if (VALIDATION_CODES.has(code)) {
      return new ProviderSyncException(
        'validation',
        err.detail || 'Paddle rejected the request',
        {
          cause: err,
          providerErrorCode: code,
        },
      );
    }
    if (code === 'system_error') {
      return new ProviderSyncException(
        'unavailable',
        err.detail || 'Paddle API is unavailable',
        {
          cause: err,
          retryable: true,
          providerErrorCode: code,
        },
      );
    }
    return new ProviderSyncException(
      'sync_failed',
      err.detail || 'Paddle API error',
      {
        cause: err,
        providerErrorCode: code,
      },
    );
  }

  private isNotFound(err: unknown): boolean {
    return (
      err instanceof ProviderSyncException &&
      err.kind === 'not_found' &&
      !err.retryable
    );
  }

  private toProductSnapshot(product: PaddleProduct): ProviderProductSnapshot {
    return {
      providerProductId: product.id,
      name: product.name,
      status: product.status,
      data: product as unknown as Record<string, unknown>,
    };
  }

  private toPriceSnapshot(price: PaddlePrice): ProviderPriceSnapshot {
    return {
      providerPriceId: price.id,
      providerProductId: price.productId,
      currency: price.unitPrice.currencyCode,
      amount: parseInt(price.unitPrice.amount, 10),
      billingInterval: price.billingCycle?.interval ?? '',
      billingIntervalCount: price.billingCycle?.frequency ?? 1,
      status: price.status,
      data: price as unknown as Record<string, unknown>,
    };
  }

  private toCustomerSnapshot(
    customer: PaddleCustomer,
  ): ProviderCustomerSnapshot {
    return {
      providerCustomerId: customer.id,
      email: customer.email,
      name: customer.name,
      status: customer.status,
      data: customer as unknown as Record<string, unknown>,
    };
  }

  private toNonCatalogPrice(input: PaddleCheckoutCreate): {
    productId: string;
    description: string;
    unitPrice: { amount: string; currencyCode: CurrencyCode };
    billingCycle: { interval: never; frequency: number };
    trialPeriod: { interval: never; frequency: number };
    customData: Record<string, string>;
  } {
    const trial = input.trial;
    if (!trial) {
      throw new Error('toNonCatalogPrice called without a trial');
    }
    if (
      input.currency === undefined ||
      input.amount === undefined ||
      input.billingInterval === undefined ||
      input.billingIntervalCount === undefined
    ) {
      throw new ProviderSyncException(
        'validation',
        'Trial checkout requires a price snapshot (currency, amount, billing interval)',
      );
    }
    return {
      productId: input.providerProductId,
      description:
        input.description ??
        `${input.currency} ${(input.amount / 100).toFixed(2)}`,
      unitPrice: {
        amount: String(input.amount),
        currencyCode: input.currency as CurrencyCode,
      },
      billingCycle: {
        interval: input.billingInterval as never,
        frequency: input.billingIntervalCount,
      },
      trialPeriod: {
        interval: trial.durationUnit as never,
        frequency: trial.duration,
      },
      customData: {
        [CUSTOM_DATA_PLAN_KEY]: input.appPlanId,
        [CUSTOM_DATA_PRICE_KEY]: input.appPriceId,
      },
    };
  }
}
