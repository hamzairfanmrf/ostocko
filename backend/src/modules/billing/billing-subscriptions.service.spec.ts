import { Test, TestingModule } from '@nestjs/testing';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { BillingSubscriptionsService } from './billing-subscriptions.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ProviderRegistryService } from './providers/provider-registry.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { BillingCustomersService } from './billing-customers.service';
import { SubscriptionRequirementService } from '@/common/services/subscription-requirement.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

const user = { id: 'u-1', organizationId: 'org-1' } as AuthenticatedUser;

const PROVIDER_ROW = {
  id: 'prov-1',
  providerKey: 'paddle',
  status: 'ACTIVE',
  environment: 'sandbox',
  configuration: {},
};

const PLAN = {
  id: 'plan-1',
  name: 'Pharmacy Pro',
  organizationType: 'PHARMACY',
  status: 'ACTIVE',
  allowTrial: true,
  trialDuration: 14,
  trialDurationUnit: 'day',
};

const PRICE = {
  id: 'price-1',
  planId: 'plan-1',
  status: 'ACTIVE',
  providerPriceId: 'pri_123',
  providerId: 'prov-1',
  provider: { ...PROVIDER_ROW },
  currency: 'USD',
  amount: 4900,
  billingInterval: 'month',
  billingIntervalCount: 1,
};

const ACTIVE_SUBSCRIPTION = {
  id: 'sub-1',
  organizationId: 'org-1',
  status: 'ACTIVE',
  providerStatus: 'active',
  providerSubscriptionId: 'sub_123',
  providerId: 'prov-1',
  planId: 'plan-1',
  planPriceId: 'price-1',
  plan: { id: 'plan-1', name: 'Pharmacy Pro' },
  planPrice: { provider: { ...PROVIDER_ROW } },
  currency: 'USD',
  amount: 4900,
  billingInterval: 'month',
  billingIntervalCount: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const TARGET_PRICE = {
  id: 'price-2',
  planId: 'plan-2',
  status: 'ACTIVE',
  providerPriceId: 'pri_456',
  providerId: 'prov-1',
  plan: { id: 'plan-2', name: 'Pharmacy Enterprise' },
  currency: 'USD',
  amount: 14900,
  billingInterval: 'month',
  billingIntervalCount: 1,
};

const SCHEDULED_CHANGE = {
  id: 'sc-1',
  changeType: 'UPGRADE',
  status: 'APPLIED',
  targetPlanId: 'plan-2',
  targetPlanPriceId: 'price-2',
  effectiveAt: new Date(),
  providerStatus: 'active',
  reason: 'Plan changed from plan-1 to plan-2',
  createdAt: new Date(),
};

describe('BillingSubscriptionsService', () => {
  let service: BillingSubscriptionsService;
  let prisma: any;
  let registry: { resolve: jest.Mock };
  let settingsCache: { getSettings: jest.Mock };
  let customers: { getOrCreateCustomer: jest.Mock };
  let provider: {
    providerKey: string;
    isConfigured: jest.Mock;
    createCheckout: jest.Mock;
    previewSubscriptionChange: jest.Mock;
    updateSubscription: jest.Mock;
    cancelSubscription: jest.Mock;
    resumeSubscription: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      organization: { findUnique: jest.fn() },
      plan: { findFirst: jest.fn() },
      planPrice: { findFirst: jest.fn() },
      planProvider: { findFirst: jest.fn() },
      organizationSubscription: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      organizationSubscriptionIntent: {
        updateMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      subscriptionScheduledChange: { create: jest.fn() },
    };

    provider = {
      providerKey: 'paddle',
      isConfigured: jest.fn().mockReturnValue(true),
      createCheckout: jest.fn(),
      previewSubscriptionChange: jest.fn(),
      updateSubscription: jest.fn(),
      cancelSubscription: jest.fn(),
      resumeSubscription: jest.fn(),
    };

    registry = { resolve: jest.fn().mockReturnValue(provider) };
    settingsCache = {
      getSettings: jest.fn().mockResolvedValue({
        billingEnabled: true,
        billingMode: 'sandbox',
      }),
    };
    customers = { getOrCreateCustomer: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingSubscriptionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ProviderRegistryService, useValue: registry },
        { provide: SettingsCacheService, useValue: settingsCache },
        { provide: BillingCustomersService, useValue: customers },
        {
          provide: SubscriptionRequirementService,
          useValue: { getRestriction: jest.fn(), assertCanWrite: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(BillingSubscriptionsService);
  });

  describe('createCheckout', () => {
    const dto = {
      planId: 'plan-1',
      priceId: 'price-1',
      applyTrial: true,
      successUrl: 'https://app/success',
      cancelUrl: 'https://app/cancel',
    };

    beforeEach(() => {
      prisma.organization.findUnique.mockResolvedValue({
        type: 'PHARMACY',
        name: 'Acme',
      });
      prisma.plan.findFirst.mockResolvedValue(PLAN);
      prisma.planPrice.findFirst.mockResolvedValue(PRICE);
      prisma.organizationSubscription.findFirst.mockResolvedValue(null);
      prisma.organizationSubscriptionIntent.updateMany.mockResolvedValue({
        count: 0,
      });
      prisma.organizationSubscriptionIntent.create.mockResolvedValue({
        id: 'intent-1',
      });
      prisma.planProvider.findFirst.mockResolvedValue({
        providerProductId: 'prod_123',
      });
      customers.getOrCreateCustomer.mockResolvedValue({
        id: 'bc-1',
        providerCustomerId: 'ctm_1',
      });
      provider.createCheckout.mockResolvedValue({
        checkoutUrl: 'https://checkout/x',
        checkoutId: 'txn_1',
      });
    });

    it('creates a checkout through the provider for a valid plan price', async () => {
      const result = await service.createCheckout(user, dto);

      expect(result).toEqual({
        checkoutUrl: 'https://checkout/x',
        checkoutId: 'txn_1',
      });
      expect(provider.createCheckout).toHaveBeenCalledWith(
        expect.objectContaining({
          providerProductId: 'prod_123',
          providerPriceId: 'pri_123',
          customerId: 'ctm_1',
          appOrganizationId: 'org-1',
          appPlanId: 'plan-1',
          appPriceId: 'price-1',
          billingInterval: 'month',
          trial: { duration: 14, durationUnit: 'day' },
        }),
        expect.any(Object),
      );
      // The claim is stamped with the provider checkout id.
      expect(prisma.organizationSubscriptionIntent.update).toHaveBeenCalledWith(
        {
          where: { id: 'intent-1' },
          data: { checkoutId: 'txn_1' },
        },
      );
    });

    it('rejects when billing is disabled on the platform', async () => {
      settingsCache.getSettings.mockResolvedValue({ billingEnabled: false });

      await expect(service.createCheckout(user, dto)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rejects when the plan is not available for the org type', async () => {
      prisma.plan.findFirst.mockResolvedValue(null);

      await expect(service.createCheckout(user, dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects when the price is not synced to the provider', async () => {
      prisma.planPrice.findFirst.mockResolvedValue({
        ...PRICE,
        providerPriceId: null,
      });

      await expect(service.createCheckout(user, dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects when the org already has an active subscription', async () => {
      prisma.organizationSubscription.findFirst.mockResolvedValue(
        ACTIVE_SUBSCRIPTION,
      );

      await expect(service.createCheckout(user, dto)).rejects.toThrow(
        'This organization already has an active subscription',
      );
      expect(
        prisma.organizationSubscriptionIntent.create,
      ).not.toHaveBeenCalled();
    });

    it('rejects a concurrent checkout for the same org with a 409 (race guard)', async () => {
      // A second admin hits createCheckout while a PENDING claim exists.
      prisma.organizationSubscriptionIntent.create.mockRejectedValue({
        code: 'P2002',
      });

      await expect(service.createCheckout(user, dto)).rejects.toThrow(
        ConflictException,
      );
      await expect(service.createCheckout(user, dto)).rejects.toThrow(
        'A checkout is already in progress for this organization',
      );
      expect(provider.createCheckout).not.toHaveBeenCalled();
    });

    it('expires the claim when the provider checkout fails so a retry is possible', async () => {
      provider.createCheckout.mockRejectedValue(new Error('provider down'));
      prisma.organizationSubscriptionIntent.updateMany.mockResolvedValue({
        count: 1,
      });

      await expect(service.createCheckout(user, dto)).rejects.toThrow(
        BadGatewayException,
      );
      expect(
        prisma.organizationSubscriptionIntent.updateMany,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'intent-1', status: 'PENDING' },
          data: { status: 'EXPIRED' },
        }),
      );
    });

    it('expires stale PENDING intents before claiming (abandoned checkouts)', async () => {
      await service.createCheckout(user, dto);

      expect(
        prisma.organizationSubscriptionIntent.updateMany,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: 'org-1',
            status: 'PENDING',
            expiresAt: { lt: expect.any(Date) },
          },
          data: { status: 'EXPIRED' },
        }),
      );
    });
  });

  describe('abandonCheckout', () => {
    it('expires the org PENDING claim and reports how many were released', async () => {
      prisma.organizationSubscriptionIntent.updateMany.mockResolvedValue({
        count: 1,
      });

      const result = await service.abandonCheckout('org-1');

      expect(
        prisma.organizationSubscriptionIntent.updateMany,
      ).toHaveBeenCalledWith({
        where: { organizationId: 'org-1', status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      expect(result).toEqual({ ok: true, expired: 1 });
    });

    it('is idempotent when there is no pending claim', async () => {
      prisma.organizationSubscriptionIntent.updateMany.mockResolvedValue({
        count: 0,
      });

      const result = await service.abandonCheckout('org-1');

      expect(result).toEqual({ ok: true, expired: 0 });
    });
  });

  describe('previewChange', () => {
    beforeEach(() => {
      prisma.organizationSubscription.findFirst.mockResolvedValue({
        ...ACTIVE_SUBSCRIPTION,
        planPrice: { provider: { ...PROVIDER_ROW } },
      });
      prisma.planPrice.findFirst.mockResolvedValue(TARGET_PRICE);
    });

    it('returns the provider proration preview for an active subscription', async () => {
      provider.previewSubscriptionChange.mockResolvedValue({
        proratedAmount: 10000,
        currency: 'USD',
        action: 'charge',
        nextBilledAt: '2026-09-01T00:00:00.000Z',
      });

      const result = await service.previewChange(user, { priceId: 'price-2' });

      expect(result.targetPlan).toEqual({
        id: 'plan-2',
        name: 'Pharmacy Enterprise',
      });
      expect(result.targetPrice.id).toBe('price-2');
      expect(result.preview).toEqual(
        expect.objectContaining({ proratedAmount: 10000, action: 'charge' }),
      );
      expect(provider.previewSubscriptionChange).toHaveBeenCalledWith(
        { subscriptionId: 'sub_123', providerPriceId: 'pri_456' },
        expect.any(Object),
      );
    });

    it('rejects when the current subscription is not active', async () => {
      prisma.organizationSubscription.findFirst.mockResolvedValue({
        ...ACTIVE_SUBSCRIPTION,
        status: 'CANCELED',
      });

      await expect(
        service.previewChange(user, { priceId: 'price-2' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('changePlan', () => {
    beforeEach(() => {
      prisma.organizationSubscription.findFirst.mockResolvedValue({
        ...ACTIVE_SUBSCRIPTION,
        planPrice: { provider: { ...PROVIDER_ROW } },
      });
      prisma.planPrice.findFirst.mockResolvedValue(TARGET_PRICE);
      provider.updateSubscription.mockResolvedValue({ status: 'active' });
      prisma.subscriptionScheduledChange.create.mockResolvedValue(
        SCHEDULED_CHANGE,
      );
    });

    it('applies the change on the provider and records the scheduled change', async () => {
      const result = await service.changePlan(user, { priceId: 'price-2' });

      expect(result.ok).toBe(true);
      expect(provider.updateSubscription).toHaveBeenCalledWith(
        { subscriptionId: 'sub_123', providerPriceId: 'pri_456' },
        expect.any(Object),
      );
      expect(prisma.subscriptionScheduledChange.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          subscriptionId: 'sub-1',
          changeType: 'UPGRADE',
          targetPlanId: 'plan-2',
          targetPlanPriceId: 'price-2',
        }),
      });
    });

    it('rejects switching to the exact same price', async () => {
      prisma.planPrice.findFirst.mockResolvedValue({
        ...PRICE,
        plan: { id: 'plan-1', name: 'Pharmacy Pro' },
      });
      await expect(
        service.changePlan(user, { priceId: 'price-1' }),
      ).rejects.toThrow('This plan is already your current plan');
      expect(provider.updateSubscription).not.toHaveBeenCalled();
    });

    it('allows switching interval on the SAME plan (different price id)', async () => {
      const yearlySamePlan = {
        ...TARGET_PRICE,
        id: 'price-yearly',
        planId: 'plan-1',
        plan: { id: 'plan-1', name: 'Pharmacy Pro' },
        amount: 58800,
        billingInterval: 'year',
      };
      prisma.planPrice.findFirst.mockResolvedValue(yearlySamePlan);
      provider.updateSubscription.mockResolvedValue({ status: 'active' });
      prisma.subscriptionScheduledChange.create.mockResolvedValue({
        ...SCHEDULED_CHANGE,
        targetPlanId: 'plan-1',
        targetPlanPriceId: 'price-yearly',
      });

      const result = await service.changePlan(user, {
        priceId: 'price-yearly',
      });

      expect(result.ok).toBe(true);
      expect(provider.updateSubscription).toHaveBeenCalledWith(
        { subscriptionId: 'sub_123', providerPriceId: 'pri_456' },
        expect.any(Object),
      );
    });
  });

  describe('cancelSubscription', () => {
    beforeEach(() => {
      prisma.organizationSubscription.findFirst.mockResolvedValue({
        ...ACTIVE_SUBSCRIPTION,
        planPrice: { provider: { ...PROVIDER_ROW } },
      });
      provider.cancelSubscription.mockResolvedValue({
        status: 'canceled',
        scheduledChange: null,
      });
      prisma.subscriptionScheduledChange.create.mockResolvedValue({
        ...SCHEDULED_CHANGE,
        changeType: 'CANCEL',
        status: 'PENDING',
        targetPlanId: null,
        targetPlanPriceId: null,
        providerStatus: 'canceled',
      });
    });

    it('schedules a cancellation at the next billing period by default', async () => {
      const result = await service.cancelSubscription(user, {});

      expect(result.ok).toBe(true);
      expect(provider.cancelSubscription).toHaveBeenCalledWith(
        expect.objectContaining({ effectiveFrom: 'next_billing_period' }),
        expect.any(Object),
      );
      expect(prisma.subscriptionScheduledChange.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          changeType: 'CANCEL',
          status: 'PENDING',
        }),
      });
    });
  });
});
