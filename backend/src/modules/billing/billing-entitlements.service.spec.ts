import { Test, TestingModule } from '@nestjs/testing';
import { BillingEntitlementsService } from './billing-entitlements.service';
import { PrismaService } from '@/prisma/prisma.service';
import { SubscriptionRequirementService } from '@/common/services/subscription-requirement.service';

const planFeature = (limit: number | null, supportsLimit = true) => ({
  limit,
  feature: { key: 'rfq', name: 'RFQ', status: 'ACTIVE', supportsLimit },
});

const subscriptionWith = (features: any[]) => ({
  id: 'sub-1',
  plan: { features },
});

describe('BillingEntitlementsService', () => {
  let service: BillingEntitlementsService;
  let prisma: any;
  let subscriptionRequirement: any;

  beforeEach(async () => {
    prisma = {
      organizationSubscription: { findFirst: jest.fn() },
      feature: { findUnique: jest.fn() },
      subscriptionUsageReset: { findFirst: jest.fn() },
      rfq: { count: jest.fn() },
      quotation: { count: jest.fn() },
      purchaseOrder: { count: jest.fn() },
      catalog: { count: jest.fn() },
      externalSupplier: { count: jest.fn() },
    };
    prisma.feature.findUnique.mockResolvedValue({ id: 'feature-1' });
    prisma.subscriptionUsageReset.findFirst.mockResolvedValue(null);

    subscriptionRequirement = {
      getRestriction: jest.fn().mockResolvedValue({ restricted: false }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingEntitlementsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: SubscriptionRequirementService,
          useValue: subscriptionRequirement,
        },
      ],
    }).compile();

    service = module.get(BillingEntitlementsService);
  });

  it('denies with no_subscription when the org has no usable subscription and the policy requires one', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(null);
    subscriptionRequirement.getRestriction.mockResolvedValue({
      restricted: true,
    });

    const check = await service.checkFeature('org-1', 'rfq');

    expect(check.allowed).toBe(false);
    expect(check.reason).toBe('no_subscription');
    expect(check.usage).toBeNull();
    expect(check.limit).toBeNull();
  });

  it('allows usage-based access with no subscription when the policy does not require one', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(null);
    subscriptionRequirement.getRestriction.mockResolvedValue({
      restricted: false,
    });
    prisma.rfq.count.mockResolvedValue(3);

    const check = await service.checkFeature('org-1', 'rfq');

    expect(check.allowed).toBe(true);
    expect(check.enabled).toBe(true);
    expect(check.limitType).toBe('UNLIMITED');
    expect(check.limit).toBeNull();
    expect(check.usage).toBe(3);
    expect(check.reason).toBeNull();
  });

  it('denies with feature_disabled when the feature is not in the plan', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(
      subscriptionWith([]),
    );

    const check = await service.checkFeature('org-1', 'rfq');

    expect(check.allowed).toBe(false);
    expect(check.reason).toBe('feature_disabled');
  });

  it('treats a limit of 0 as disabled, not "0 of 0 used"', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(
      subscriptionWith([planFeature(0)]),
    );

    const check = await service.checkFeature('org-1', 'rfq');

    expect(check.allowed).toBe(false);
    expect(check.reason).toBe('feature_disabled');
    expect(check.usage).toBeNull();
    expect(check.limit).toBe(0);
  });

  it('blocks create when usage reaches the count limit', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(
      subscriptionWith([planFeature(10)]),
    );
    prisma.rfq.count.mockResolvedValue(10);

    const check = await service.checkFeature('org-1', 'rfq');

    expect(check.limitType).toBe('COUNT');
    expect(check.usage).toBe(10);
    expect(check.limit).toBe(10);
    expect(check.limitReached).toBe(true);
    expect(check.allowed).toBe(false);
    expect(check.reason).toBe('limit_reached');
  });

  it('allows when usage is below the limit', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(
      subscriptionWith([planFeature(10)]),
    );
    prisma.rfq.count.mockResolvedValue(3);

    const check = await service.checkFeature('org-1', 'rfq');

    expect(check.allowed).toBe(true);
    expect(check.limitReached).toBe(false);
    expect(check.reason).toBeNull();
  });

  it('treats a null limit as unlimited', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(
      subscriptionWith([planFeature(null)]),
    );
    prisma.rfq.count.mockResolvedValue(500);

    const check = await service.checkFeature('org-1', 'rfq');

    expect(check.allowed).toBe(true);
    expect(check.limitType).toBe('UNLIMITED');
    expect(check.limit).toBeNull();
    expect(check.usage).toBe(500);
  });

  it('handles pure on/off features without a usage count', async () => {
    prisma.organizationSubscription.findFirst.mockResolvedValue(
      subscriptionWith([planFeature(null, false)]),
    );

    const check = await service.checkFeature('org-1', 'quotation_comparison');

    expect(check.allowed).toBe(true);
    expect(check.limitType).toBe('BOOLEAN');
    expect(check.usage).toBeNull();
  });
});
