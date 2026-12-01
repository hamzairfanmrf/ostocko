import { Injectable } from '@nestjs/common';
import {
  BillingProvider,
  ProviderCapabilities,
  ProviderCheckoutInput,
  ProviderCheckoutResult,
  ProviderConfiguration,
  ProviderCustomerInput,
  ProviderCustomerResult,
  ProviderCustomerSnapshot,
  ProviderPreviewInput,
  ProviderPreviewResult,
  ProviderPriceInput,
  ProviderPriceResult,
  ProviderPriceSnapshot,
  ProviderProductInput,
  ProviderProductResult,
  ProviderProductSnapshot,
  ProviderSubscriptionCancelInput,
  ProviderSubscriptionChangeInput,
  ProviderSubscriptionReference,
  ProviderSubscriptionResult,
  ProviderSubscriptionSnapshot,
  ProviderTrialInput,
  ProviderTrialResult,
  ProviderWebhookContext,
  ProviderWebhookEvent,
} from './billing-provider.abstract';
import { notImplementable } from './billing-provider.abstract';
import { PaddleClient } from './paddle/paddle.client';
import { ProviderSyncException } from './provider.errors';

/**
 * Paddle provider (Phase 2 + Phase 3.1).
 *
 * Maps the provider-agnostic plan/price contract onto Paddle products and
 * prices, handles Paddle webhook signature verification, and maps the
 * organization customer + checkout/subscription lifecycle onto Paddle
 * customers and hosted checkouts. All Paddle SDK usage lives behind
 * PaddleClient (this directory); nothing provider-specific leaks into the
 * billing services.
 *
 * Credentials are NOT stored in the database. They come from the environment,
 * keyed by the provider's environment (mode): PADDLE_SANDBOX_API_KEY,
 * PADDLE_SANDBOX_WEBHOOK_SECRET, PADDLE_PRODUCTION_API_KEY,
 * PADDLE_PRODUCTION_WEBHOOK_SECRET. The admin API only ever edits provider
 * metadata — secrets never leave the server.
 *
 * Capabilities today: products, prices, webhooks, subscriptions (checkout +
 * read). Trial-based checkouts are supported through createCheckout; the
 * dedicated createTrial operation stays unimplemented. Cancellation/updates
 * (updateSubscription, cancelSubscription, previewSubscriptionChange) are
 * Phase 3.2+ and remain explicit stubs.
 */
@Injectable()
export class PaddleProvider extends BillingProvider {
  readonly providerKey = 'paddle';
  readonly displayName = 'Paddle';

  readonly capabilities: ProviderCapabilities = {
    products: true,
    prices: true,
    webhooks: true,
    trials: false,
    subscriptions: true,
    proration: true,
  };

  isConfigured(configuration?: ProviderConfiguration): boolean {
    const environment = configuration?.environment ?? 'sandbox';
    return this.env('API_KEY', environment).length > 0;
  }

  // ── Product lifecycle ────────────────────────────────────────────────────

  async createProduct(
    input: ProviderProductInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderProductResult> {
    const client = this.createClient(configuration);
    const providerProductId = await client.createProduct({
      name: input.name,
      description: input.description,
      organizationType: input.organizationType,
      appPlanId: input.externalId ?? '',
    });
    return { providerProductId };
  }

  async updateProduct(
    providerProductId: string,
    input: Partial<ProviderProductInput>,
    configuration?: ProviderConfiguration,
  ): Promise<void> {
    const client = this.createClient(configuration);
    await client.updateProduct(providerProductId, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.description !== undefined && {
        description: input.description,
      }),
    });
  }

  async archiveProduct(
    providerProductId: string,
    configuration?: ProviderConfiguration,
  ): Promise<void> {
    const client = this.createClient(configuration);
    await client.archiveProduct(providerProductId);
  }

  async getProduct(
    providerProductId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderProductSnapshot | null> {
    const client = this.createClient(configuration);
    return client.getProduct(providerProductId);
  }

  findProductByExternalId = async (
    externalId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderProductSnapshot | null> => {
    const client = this.createClient(configuration);
    const productId = await client.findProductByAppPlanId(externalId);
    if (!productId) return null;
    return client.getProduct(productId);
  };

  // ── Price lifecycle ──────────────────────────────────────────────────────

  private static readonly SUPPORTED_CURRENCIES = new Set([
    'ARS',
    'AUD',
    'BRL',
    'CAD',
    'CHF',
    'CLP',
    'CNY',
    'COP',
    'CZK',
    'DKK',
    'EUR',
    'GBP',
    'HKD',
    'HUF',
    'ILS',
    'INR',
    'JPY',
    'KRW',
    'MXN',
    'NOK',
    'NZD',
    'PEN',
    'PLN',
    'RUB',
    'SEK',
    'SGD',
    'THB',
    'TRY',
    'TWD',
    'UAH',
    'USD',
    'VND',
    'ZAR',
  ]);

  async createPrice(
    input: ProviderPriceInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderPriceResult> {
    const currency = input.currency?.toUpperCase();
    if (!PaddleProvider.SUPPORTED_CURRENCIES.has(currency)) {
      throw new ProviderSyncException(
        'validation',
        `Currency ${input.currency} is not supported by Paddle. Supported currencies: ${[...PaddleProvider.SUPPORTED_CURRENCIES].join(', ')}`,
      );
    }
    const client = this.createClient(configuration);
    const providerPriceId = await client.createPrice({
      providerProductId: input.providerProductId,
      appPriceId: input.externalId ?? '',
      currency: input.currency,
      amount: input.amount,
      billingInterval: input.billingInterval,
      billingIntervalCount: input.billingIntervalCount,
      description: input.description,
    });
    return { providerPriceId };
  }

  async updatePrice(
    providerPriceId: string,
    input: Partial<ProviderPriceInput>,
    configuration?: ProviderConfiguration,
  ): Promise<void> {
    const client = this.createClient(configuration);
    // Paddle prices only allow cosmetic updates; amount/billing changes are
    // handled by replace (new price + archive old) in the sync service.
    await client.updatePrice(providerPriceId, {
      ...(input.description !== undefined && {
        description: input.description,
      }),
    });
  }

  async archivePrice(
    providerPriceId: string,
    configuration?: ProviderConfiguration,
  ): Promise<void> {
    const client = this.createClient(configuration);
    await client.archivePrice(providerPriceId);
  }

  async getPrice(
    providerPriceId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderPriceSnapshot | null> {
    const client = this.createClient(configuration);
    return client.getPrice(providerPriceId);
  }

  findPriceByExternalId = async (
    providerProductId: string,
    externalId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderPriceSnapshot | null> => {
    const client = this.createClient(configuration);
    const priceId = await client.findPriceByAppPriceId(
      providerProductId,
      externalId,
    );
    if (!priceId) return null;
    return client.getPrice(priceId);
  };

  // ── Customer lifecycle (Phase 3.1) ────────────────────────────────────────

  async createCustomer(
    input: ProviderCustomerInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderCustomerResult> {
    const client = this.createClient(configuration);
    const providerCustomerId = await client.createCustomer({
      email: input.email,
      name: input.name,
      appOrganizationId: input.organizationId,
    });
    return { providerCustomerId };
  }

  async getCustomer(
    customerId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderCustomerSnapshot | null> {
    const client = this.createClient(configuration);
    return client.getCustomer(customerId);
  }

  findCustomerByExternalId = async (
    externalId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderCustomerSnapshot | null> => {
    const client = this.createClient(configuration);
    const customerId = await client.findCustomerByAppOrganizationId(externalId);
    if (!customerId) return null;
    return client.getCustomer(customerId);
  };

  // ── Checkout / subscription lifecycle (Phase 3.1) ────────────────────────

  async createCheckout(
    input: ProviderCheckoutInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderCheckoutResult> {
    const client = this.createClient(configuration);
    const result = await client.createCheckout({
      appOrganizationId: input.appOrganizationId ?? '',
      appPlanId: input.appPlanId ?? input.planId,
      appPriceId: input.appPriceId ?? '',
      providerProductId: input.providerProductId,
      providerPriceId: input.providerPriceId,
      customerId: input.customerId,
      currency: input.currency,
      amount: input.amount,
      billingInterval: input.billingInterval,
      billingIntervalCount: input.billingIntervalCount,
      successUrl: input.successUrl,
      trial: input.trial,
    });
    return {
      checkoutUrl: result.checkoutUrl,
      checkoutId: result.checkoutId,
    };
  }

  async getSubscription(
    subscriptionId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult> {
    const client = this.createClient(configuration);
    const subscription = await client.getSubscription(subscriptionId);
    if (!subscription) {
      throw new ProviderSyncException(
        'not_found',
        `Paddle subscription ${subscriptionId} not found`,
      );
    }
    return toSubscriptionResult(subscription);
  }

  fetchSubscription = async (
    subscriptionId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionSnapshot | null> => {
    const client = this.createClient(configuration);
    const subscription = await client.getSubscription(subscriptionId);
    if (!subscription) return null;
    return {
      subscriptionId: subscription.id,
      status: subscription.status,
      data: subscription as unknown as Record<string, unknown>,
    };
  };

  listSubscriptions = async (
    customerId: string,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionReference[]> => {
    const client = this.createClient(configuration);
    return client.listSubscriptionsByCustomer(customerId);
  };

  async updateSubscription(
    input: ProviderSubscriptionChangeInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult> {
    if (!input.providerPriceId && !input.scheduledChange) {
      throw new ProviderSyncException(
        'validation',
        'updateSubscription requires a providerPriceId or scheduledChange',
      );
    }

    console.log(`[PaddleProvider] updateSubscription called:`, {
      subscriptionId: input.subscriptionId,
      providerPriceId: input.providerPriceId,
      quantity: input.quantity ?? 1,
    });

    // Validate that IDs look like Paddle IDs (they start with specific prefixes)
    if (!input.subscriptionId.startsWith('sub_')) {
      console.error(
        `[PaddleProvider] Invalid Paddle subscription ID format: ${input.subscriptionId} (should start with 'sub_')`,
      );
      throw new ProviderSyncException(
        'validation',
        `Invalid Paddle subscription ID format: ${input.subscriptionId}. Expected format: sub_*`,
      );
    }

    if (input.providerPriceId && !input.providerPriceId.startsWith('pri_')) {
      console.error(
        `[PaddleProvider] Invalid Paddle price ID format: ${input.providerPriceId} (should start with 'pri_')`,
      );
      throw new ProviderSyncException(
        'validation',
        `Invalid Paddle price ID format: ${input.providerPriceId}. Expected format: pri_*`,
      );
    }

    try {
      const client = this.createClient(configuration);
      const subscription = await client.updateSubscription(
        input.subscriptionId,
        {
          ...(input.providerPriceId
            ? {
                providerPriceId: input.providerPriceId,
                quantity: input.quantity,
              }
            : {}),
          ...(input.scheduledChange !== undefined
            ? { scheduledChange: input.scheduledChange as never }
            : {}),
        },
      );
      return toSubscriptionResult(subscription);
    } catch (err) {
      console.error(`[PaddleProvider] updateSubscription failed:`, {
        subscriptionId: input.subscriptionId,
        providerPriceId: input.providerPriceId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  async cancelSubscription(
    input: ProviderSubscriptionCancelInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult> {
    const client = this.createClient(configuration);
    const effectiveFrom =
      input.effectiveFrom === 'immediately'
        ? 'immediately'
        : 'next_billing_period';
    const subscription = await client.cancelSubscription(
      input.subscriptionId,
      effectiveFrom,
    );
    return toSubscriptionResult(subscription);
  }

  async resumeSubscription(
    input: { subscriptionId: string; effectiveFrom?: string },
    configuration?: ProviderConfiguration,
  ): Promise<ProviderSubscriptionResult> {
    const client = this.createClient(configuration);
    const effectiveFrom =
      input.effectiveFrom === 'immediately'
        ? 'immediately'
        : 'next_billing_period';
    const subscription = await client.resumeSubscription(
      input.subscriptionId,
      effectiveFrom,
    );
    return toSubscriptionResult(subscription);
  }

  async previewSubscriptionChange(
    input: ProviderPreviewInput,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderPreviewResult> {
    if (!input.providerPriceId) {
      throw new ProviderSyncException(
        'validation',
        'previewSubscriptionChange requires a providerPriceId',
      );
    }
    const client = this.createClient(configuration);
    const preview = await client.previewSubscriptionChange(
      input.subscriptionId,
      { providerPriceId: input.providerPriceId, quantity: input.quantity },
    );
    return {
      proratedAmount: preview.proratedAmount,
      currency: preview.currency,
      action: preview.action,
      nextBilledAt: preview.nextBilledAt,
    };
  }

  // ── Trials (Phase 3+) ────────────────────────────────────────────────────
  createTrial(
    _input: ProviderTrialInput,
    _configuration?: ProviderConfiguration,
  ): Promise<ProviderTrialResult> {
    return notImplementable('paddle', 'createTrial');
  }

  // ── Webhooks ─────────────────────────────────────────────────────────────

  async verifyWebhookSignature(
    context: ProviderWebhookContext,
    configuration?: ProviderConfiguration,
  ): Promise<boolean> {
    const client = this.createClient(configuration);
    const rawBody = toRawBody(context);
    if (rawBody === null || !context.signature) return false;
    return client.verifySignature(rawBody, context.signature);
  }

  async parseWebhook(
    context: ProviderWebhookContext,
    configuration?: ProviderConfiguration,
  ): Promise<ProviderWebhookEvent | null> {
    const client = this.createClient(configuration);
    const rawBody = toRawBody(context);
    if (rawBody === null || !context.signature) return null;
    const event = await client.parseWebhook(rawBody, context.signature);
    if (!event) return null;
    return {
      eventId: event.eventId,
      eventType: event.eventType,
      occurredAt: new Date(event.occurredAt),
      data: event.data,
    };
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private createClient(configuration?: ProviderConfiguration): PaddleClient {
    const environment = configuration?.environment ?? 'sandbox';
    const apiKey = this.env('API_KEY', environment);
    if (apiKey.length === 0) {
      throw new ProviderSyncException(
        'configuration',
        `Paddle API key is not configured for the '${environment}' environment`,
      );
    }
    const webhookSecret = this.env('WEBHOOK_SECRET', environment);
    return new PaddleClient({
      apiKey,
      environment,
      ...(webhookSecret.length > 0 ? { webhookSecret } : {}),
    });
  }

  private env(kind: 'API_KEY' | 'WEBHOOK_SECRET', environment: string): string {
    const envName = `PADDLE_${environment.toUpperCase()}_${kind}`;
    return process.env[envName] ?? '';
  }
}

function toRawBody(context: ProviderWebhookContext): string | Buffer | null {
  const raw = context.rawBody;
  if (typeof raw === 'string' || Buffer.isBuffer(raw)) return raw;
  return null;
}

/** Maps a Paddle subscription onto the provider-agnostic result contract. */
function toSubscriptionResult(subscription: {
  id: string;
  status: string;
  scheduledChange?: {
    action: string;
    effectiveAt: string;
    resumeAt: string | null;
  } | null;
}): ProviderSubscriptionResult {
  return {
    subscriptionId: subscription.id,
    status: subscription.status,
    scheduledChange: subscription.scheduledChange
      ? {
          action: subscription.scheduledChange.action,
          effectiveAt: subscription.scheduledChange.effectiveAt,
          resumeAt: subscription.scheduledChange.resumeAt,
        }
      : null,
  };
}
