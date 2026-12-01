import {
  Controller,
  Logger,
  Param,
  Post,
  RawBody,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '@/common/decorators/public.decorator';
import { PrismaService } from '@/prisma/prisma.service';
import { ProviderRegistryService } from './providers/provider-registry.service';
import type {
  ProviderConfiguration,
  ProviderWebhookContext,
  ProviderWebhookEvent,
} from './providers/billing-provider.abstract';
import { BillingProviderEventsService } from './billing-provider-events.service';
import { BillingSubscriptionEventsService } from './billing-subscription-events.service';

/**
 * Provider webhook ingress: POST /api/webhooks/billing/:providerKey/:environment
 *
 * Flow: resolve provider → verify signature (fail closed) → parse → persist
 * idempotently → ack 200 → process in the background. Re-deliveries ack
 * immediately without re-processing (single row per provider event id).
 *
 * Processing: subscription.* events are applied to the local subscription
 * ledger (provider state is authoritative); other events are recorded and
 * marked processed without business handling yet.
 *
 * The environment segment disambiguates sandbox vs live instances of the same
 * provider key (e.g. Paddle sandbox and Paddle production).
 */
@ApiExcludeController()
@Controller('webhooks/billing')
export class BillingWebhooksController {
  private readonly logger = new Logger(BillingWebhooksController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistryService,
    private readonly events: BillingProviderEventsService,
    private readonly subscriptionEvents: BillingSubscriptionEventsService,
  ) {}

  @Public()
  @Post(':providerKey/:environment')
  async handleWebhook(
    @Param('providerKey') providerKey: string,
    @Param('environment') environment: string,
    @Req() req: Request,
    @RawBody() rawBody: Buffer,
    @Res() res: Response,
  ): Promise<void> {
    const signature = req.headers['paddle-signature'] as string | undefined;

    const providerRow = await this.prisma.billingProvider.findUnique({
      where: {
        providerKey_environment: { providerKey, environment },
      },
      select: { id: true, configuration: true, environment: true },
    });
    const provider = this.registry.resolve(providerKey);
    if (!providerRow || !provider || !provider.capabilities.webhooks) {
      this.logger.warn(
        `Webhook for unknown provider: ${providerKey}/${environment}`,
      );
      res.status(404).json({ error: 'Unknown billing provider' });
      return;
    }

    const stored = (providerRow.configuration ?? {}) as Record<string, unknown>;
    const configuration: ProviderConfiguration = {
      ...stored,
      environment: providerRow.environment,
    };
    const context: ProviderWebhookContext = {
      payload: req.body,
      rawBody,
      signature,
    };

    let valid: boolean;
    try {
      valid = await provider.verifyWebhookSignature(context, configuration);
    } catch (err) {
      this.logger.warn(`Webhook verification error for ${providerKey}:`, err);
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }
    if (!valid) {
      this.logger.warn(`Webhook signature invalid for ${providerKey}`);
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    let event: ProviderWebhookEvent;
    try {
      const parsed = await provider.parseWebhook(context, configuration);
      if (!parsed) {
        res.status(401).json({ error: 'Invalid signature' });
        return;
      }
      event = parsed;
    } catch (err) {
      this.logger.warn(`Webhook parse failed for ${providerKey}:`, err);
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    const { row, outcome } = await this.events.persistEvent(
      providerRow.id,
      event,
    );
    res.status(200).json({
      received: true,
      eventId: row.id,
      idempotent: outcome !== 'created',
    });

    if (outcome !== 'created') return;

    this.events
      .markProcessing(row.id)
      .then(() => this.processEvent(providerRow.id, event))
      .then((handled) =>
        handled
          ? this.events.markProcessed(row.id)
          : this.events.markIgnored(row.id, 'Not handled by any processor'),
      )
      .catch(async (err) => {
        this.logger.error(
          `Webhook processing failed for event ${event.eventId}:`,
          err,
        );
        await this.events.markFailed(row.id, errorMessage(err));
      });
  }

  private async processEvent(
    providerId: string,
    event: ProviderWebhookEvent,
  ): Promise<boolean> {
    if (this.subscriptionEvents.isSubscriptionEvent(event.eventType)) {
      return this.subscriptionEvents.process(event, providerId);
    }
    return false;
  }
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Unknown webhook processing error';
}
