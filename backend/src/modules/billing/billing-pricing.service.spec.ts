import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { BillingPricingService } from './billing-pricing.service';
import { PrismaService } from '@/prisma/prisma.service';

const PLAN = {
  id: 'plan-1',
  name: 'Pharmacy Pro',
  description: null,
  displayOrder: 0,
  allowTrial: true,
  trialDuration: 14,
  trialDurationUnit: 'day',
  label: 'PRO',
  prices: [
    {
      id: 'price-1',
      currency: 'USD',
      amount: 4900,
      billingInterval: 'month',
      billingIntervalCount: 1,
      status: 'ACTIVE',
      providerPriceId: 'pri_123',
    },
  ],
};

describe('BillingPricingService', () => {
  let service: BillingPricingService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      organization: { findUnique: jest.fn() },
      plan: { findMany: jest.fn(), findFirst: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingPricingService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(BillingPricingService);
  });

  it('only queries plans that are synced to the provider', async () => {
    prisma.organization.findUnique.mockResolvedValue({ type: 'PHARMACY' });
    prisma.plan.findMany.mockResolvedValue([PLAN]);

    const plans = await service.listAvailablePlansForOrg('org-1');

    expect(prisma.plan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationType: 'PHARMACY',
          status: 'ACTIVE',
          providerMappings: {
            some: { syncStatus: 'SYNCED', providerProductId: { not: null } },
          },
          prices: {
            some: { status: 'ACTIVE', providerPriceId: { not: null } },
          },
        }),
      }),
    );
    expect(plans).toEqual([
      expect.objectContaining({
        id: 'plan-1',
        name: 'Pharmacy Pro',
        prices: [
          expect.objectContaining({
            id: 'price-1',
            providerPriceId: 'pri_123',
          }),
        ],
      }),
    ]);
  });

  it('filters out inactive prices from the serialized response', async () => {
    prisma.organization.findUnique.mockResolvedValue({ type: 'PHARMACY' });
    prisma.plan.findMany.mockResolvedValue([
      {
        ...PLAN,
        prices: [
          ...PLAN.prices,
          {
            id: 'price-inactive',
            currency: 'USD',
            amount: 2900,
            billingInterval: 'year',
            billingIntervalCount: 1,
            status: 'INACTIVE',
            providerPriceId: 'pri_999',
          },
        ],
      },
    ]);

    const plans = await service.listAvailablePlansForOrg('org-1');

    expect(plans[0].prices.map((p) => p.id)).toEqual(['price-1']);
  });

  it('returns a single plan when it is available and synced', async () => {
    prisma.organization.findUnique.mockResolvedValue({ type: 'PHARMACY' });
    prisma.plan.findFirst.mockResolvedValue(PLAN);

    const plan = await service.getAvailablePlan('plan-1', 'org-1');

    expect(plan.id).toBe('plan-1');
    expect(prisma.plan.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'plan-1',
          organizationType: 'PHARMACY',
          providerMappings: expect.any(Object),
          prices: expect.any(Object),
        }),
      }),
    );
  });

  it('rejects when the plan is not available for the org type', async () => {
    prisma.organization.findUnique.mockResolvedValue({ type: 'PHARMACY' });
    prisma.plan.findFirst.mockResolvedValue(null);

    await expect(service.getAvailablePlan('plan-x', 'org-1')).rejects.toThrow(
      BadRequestException,
    );
  });
});
