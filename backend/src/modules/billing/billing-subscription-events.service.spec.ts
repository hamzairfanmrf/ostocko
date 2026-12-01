import { Test, TestingModule } from '@nestjs/testing';
import { BillingSubscriptionEventsService } from './billing-subscription-events.service';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import type { ProviderWebhookEvent } from './providers/billing-provider.abstract';

const EVENT = (
  eventType: string,
  data: Record<string, unknown>,
): ProviderWebhookEvent =>
  ({
    eventId: `evt_${eventType}`,
    eventType,
    occurredAt: '2026-08-12T00:00:00.000Z',
    data,
  }) as unknown as ProviderWebhookEvent;

const SUBSCRIPTION_DATA = (overrides: Record<string, unknown> = {}) => ({
  id: 'sub_123',
  status: 'active',
  customerId: 'ctm_1',
  customData: {
    app_organization_id: 'org-1',
    app_plan_id: 'plan-1',
    app_price_id: 'price-1',
  },
  items: [
    {
      id: 'itm_1',
      price: {
        id: 'pri_123',
        unitPrice: { amount: '4900', currencyCode: 'USD' },
        billingCycle: { interval: 'month', frequency: 1 },
      },
    },
  ],
  currentBillingPeriod: {
    startsAt: '2026-08-12T00:00:00.000Z',
    endsAt: '2026-09-12T00:00:00.000Z',
  },
  ...overrides,
});

const SYNCED_ROW = {
  id: 'sub-1',
  planId: 'plan-1',
  planPriceId: 'price-1',
  status: 'ACTIVE',
};

describe('BillingSubscriptionEventsService', () => {
  let service: BillingSubscriptionEventsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      planPrice: { findFirst: jest.fn().mockResolvedValue(null) },
      billingCustomer: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn(),
      },
      organizationSubscription: {
        findUnique: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        upsert: jest.fn(),
      },
      subscriptionHistory: { create: jest.fn() },
      subscriptionScheduledChange: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      organizationSubscriptionIntent: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    prisma.billingCustomer.upsert.mockResolvedValue({
      id: 'bc-1',
      organizationId: 'org-1',
      providerId: 'prov-1',
      providerCustomerId: 'ctm_1',
      email: '',
    });
    prisma.organizationSubscription.upsert.mockResolvedValue({
      ...SYNCED_ROW,
      providerSubscriptionId: 'sub_123',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingSubscriptionEventsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: NotificationService,
          useValue: { notifySubscriptionLifecycle: jest.fn() },
        },
        {
          provide: ActivityService,
          useValue: { record: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get(BillingSubscriptionEventsService);
  });

  it('isSubscriptionEvent only matches subscription.* events', () => {
    expect(service.isSubscriptionEvent('subscription.created')).toBe(true);
    expect(service.isSubscriptionEvent('subscription.updated')).toBe(true);
    expect(service.isSubscriptionEvent('transaction.completed')).toBe(false);
  });

  it('ignores non-subscription events', async () => {
    await expect(
      service.process(EVENT('transaction.completed', {}), 'prov-1'),
    ).resolves.toBe(false);
  });

  it('ignores events without a routable subscription id', async () => {
    await expect(
      service.process(
        EVENT('subscription.activated', { status: 'active' }),
        'prov-1',
      ),
    ).resolves.toBe(false);
  });

  it('creates a subscription row, writes SUBSCRIBED history, and completes the checkout intent', async () => {
    prisma.organizationSubscription.findUnique.mockResolvedValue(null);

    const consumed = await service.process(
      EVENT('subscription.created', SUBSCRIPTION_DATA()),
      'prov-1',
    );

    expect(consumed).toBe(true);
    expect(prisma.organizationSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          providerId_providerSubscriptionId: {
            providerId: 'prov-1',
            providerSubscriptionId: 'sub_123',
          },
        },
        create: expect.objectContaining({
          organizationId: 'org-1',
          planId: 'plan-1',
          planPriceId: 'price-1',
          status: 'ACTIVE',
          amount: 4900,
          billingInterval: 'month',
          billingIntervalCount: 1,
        }),
      }),
    );
    expect(prisma.subscriptionHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ eventType: 'SUBSCRIBED' }),
    });
    // The checkout claim is released once the provider confirms the subscription.
    expect(
      prisma.organizationSubscriptionIntent.updateMany,
    ).toHaveBeenCalledWith({
      where: { organizationId: 'org-1', status: 'PENDING' },
      data: { status: 'COMPLETED' },
    });
  });

  it('demotes any previously active subscription before inserting a new one', async () => {
    prisma.organizationSubscription.findUnique.mockResolvedValue(null);

    await service.process(
      EVENT('subscription.created', SUBSCRIPTION_DATA()),
      'prov-1',
    );

    expect(prisma.organizationSubscription.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE', 'PAUSED'] },
        },
        data: { status: 'CANCELED' },
      }),
    );
  });

  it('does not duplicate history when the same subscription updates to the same status', async () => {
    prisma.organizationSubscription.findUnique.mockResolvedValue(SYNCED_ROW);

    const consumed = await service.process(
      EVENT('subscription.updated', SUBSCRIPTION_DATA({ status: 'active' })),
      'prov-1',
    );

    expect(consumed).toBe(true);
    expect(prisma.subscriptionHistory.create).not.toHaveBeenCalled();
  });

  it('records CANCELED history and confirms pending cancellations', async () => {
    prisma.organizationSubscription.findUnique.mockResolvedValue(SYNCED_ROW);

    await service.process(
      EVENT('subscription.canceled', SUBSCRIPTION_DATA({ status: 'canceled' })),
      'prov-1',
    );

    expect(prisma.subscriptionHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'CANCELED',
        toStatus: 'CANCELED',
      }),
    });
    expect(prisma.subscriptionScheduledChange.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          subscriptionId: 'sub-1',
          changeType: 'CANCEL',
          status: 'PENDING',
        },
        data: { status: 'APPLIED', providerStatus: 'canceled' },
      }),
    );
  });

  it('returns false when the event cannot be mapped to a local plan/price', async () => {
    const consumed = await service.process(
      EVENT('subscription.created', SUBSCRIPTION_DATA({ customData: {} })),
      'prov-1',
    );

    expect(consumed).toBe(false);
    expect(prisma.organizationSubscription.upsert).not.toHaveBeenCalled();
  });

  it('ignores unknown provider statuses (fail-safe)', async () => {
    const consumed = await service.process(
      EVENT(
        'subscription.created',
        SUBSCRIPTION_DATA({ status: 'super_active' }),
      ),
      'prov-1',
    );

    expect(consumed).toBe(false);
    expect(prisma.organizationSubscription.upsert).not.toHaveBeenCalled();
  });
});
