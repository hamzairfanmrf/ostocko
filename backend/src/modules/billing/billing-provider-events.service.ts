import { Injectable } from '@nestjs/common';
import { BillingProviderEventStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { toProviderEventResponse } from './billing.serializers';
import type { ProviderWebhookEvent } from './providers/billing-provider.abstract';

/**
 * Persisted webhook event ledger. Every verified provider event is stored with
 * its (providerId, providerEventId) unique pair so Paddle re-deliveries are
 * idempotent: the second delivery acks without re-processing.
 *
 * Phase 2 records catalog events (product/price.*). Subscription events arrive
 * but are recorded only — their business handling is Phase 3.
 */
@Injectable()
export class BillingProviderEventsService {
  constructor(private readonly prisma: PrismaService) {}

  async persistEvent(
    providerId: string,
    event: ProviderWebhookEvent,
  ): Promise<{
    row: {
      id: string;
      status: string;
      providerEventId: string;
    };
    outcome: 'created' | 'duplicate' | 'in_flight';
  }> {
    const existing = await this.prisma.billingProviderEvent.findUnique({
      where: {
        providerId_providerEventId: {
          providerId,
          providerEventId: event.eventId,
        },
      },
    });
    if (existing) {
      return {
        row: existing,
        outcome:
          existing.status === BillingProviderEventStatus.PROCESSING
            ? 'in_flight'
            : 'duplicate',
      };
    }

    const row = await this.prisma.billingProviderEvent.create({
      data: {
        providerId,
        providerEventId: event.eventId,
        eventType: event.eventType,
        payload: event.data ?? {},
        status: BillingProviderEventStatus.RECEIVED,
      },
    });
    return { row, outcome: 'created' };
  }

  async markProcessing(eventRowId: string): Promise<void> {
    await this.prisma.billingProviderEvent.update({
      where: { id: eventRowId },
      data: { status: BillingProviderEventStatus.PROCESSING },
    });
  }

  async markProcessed(eventRowId: string): Promise<void> {
    await this.prisma.billingProviderEvent.update({
      where: { id: eventRowId },
      data: {
        status: BillingProviderEventStatus.PROCESSED,
        processedAt: new Date(),
        error: null,
      },
    });
  }

  async markIgnored(eventRowId: string, reason: string): Promise<void> {
    await this.prisma.billingProviderEvent.update({
      where: { id: eventRowId },
      data: {
        status: BillingProviderEventStatus.IGNORED,
        processedAt: new Date(),
        error: reason,
      },
    });
  }

  async markFailed(eventRowId: string, error: string): Promise<void> {
    await this.prisma.billingProviderEvent.update({
      where: { id: eventRowId },
      data: {
        status: BillingProviderEventStatus.FAILED,
        processedAt: new Date(),
        error,
      },
    });
  }

  /** Recent events for a provider, newest first (admin event log). */
  async listEvents(providerId: string, limit = 50) {
    const rows = await this.prisma.billingProviderEvent.findMany({
      where: { providerId },
      orderBy: { receivedAt: 'desc' },
      take: limit,
    });
    return rows.map(toProviderEventResponse);
  }
}
