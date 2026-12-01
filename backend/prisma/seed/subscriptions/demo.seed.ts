import type {
  BillingProvider,
  Organization,
  OrganizationSubscription,
  Plan,
  PlanPrice,
  PrismaClient,
} from '../../../src/prisma/generated/client.js';

export interface SeededExampleSubscriptions {
  activeSubscription: OrganizationSubscription;
  trialSubscription: OrganizationSubscription;
  expiredSubscription: OrganizationSubscription;
}

interface SeedExampleSubscriptionsInput {
  provider: BillingProvider;
  pharmacyOrg: Organization;
  supplierOrg1: Organization;
  supplierOrg2: Organization;
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function resolvePlan(
  prisma: PrismaClient,
  provider: BillingProvider,
  organizationType: 'PHARMACY' | 'SUPPLIER',
  name: string,
): Promise<{ plan: Plan; monthlyPrice: PlanPrice }> {
  const plan = await prisma.plan.findFirstOrThrow({
    where: { name, organizationType, status: 'ACTIVE' },
  });
  const monthlyPrice = await prisma.planPrice.findFirstOrThrow({
    where: { planId: plan.id, providerId: provider.id, billingInterval: 'month', status: 'ACTIVE' },
  });
  return { plan, monthlyPrice };
}

async function upsertCustomer(
  prisma: PrismaClient,
  provider: BillingProvider,
  org: Organization,
  providerCustomerId: string,
) {
  return prisma.billingCustomer.upsert({
    where: {
      organizationId_providerId: { organizationId: org.id, providerId: provider.id },
    },
    update: { providerCustomerId, email: org.email },
    create: {
      organizationId: org.id,
      providerId: provider.id,
      providerCustomerId,
      email: org.email,
    },
  });
}

async function createSubscription(
  prisma: PrismaClient,
  input: {
    provider: BillingProvider;
    org: Organization;
    customerId: string;
    providerSubscriptionId: string;
    plan: Plan;
    planPrice: PlanPrice;
    status: OrganizationSubscription['status'];
    providerStatus: string;
    startedAt: Date;
    trialStart?: Date;
    trialEnd?: Date;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
    firstBilledAt?: Date;
    nextBilledAt?: Date;
    canceledAt?: Date;
  },
): Promise<OrganizationSubscription> {
  return prisma.organizationSubscription.upsert({
    where: {
      providerId_providerSubscriptionId: {
        providerId: input.provider.id,
        providerSubscriptionId: input.providerSubscriptionId,
      },
    },
    update: {
      organizationId: input.org.id,
      billingCustomerId: input.customerId,
      planId: input.plan.id,
      planPriceId: input.planPrice.id,
      status: input.status,
      providerStatus: input.providerStatus,
      currency: input.planPrice.currency,
      amount: input.planPrice.amount,
      billingInterval: input.planPrice.billingInterval,
      billingIntervalCount: input.planPrice.billingIntervalCount,
      startedAt: input.startedAt,
      trialStart: input.trialStart ?? null,
      trialEnd: input.trialEnd ?? null,
      currentPeriodStart: input.currentPeriodStart,
      currentPeriodEnd: input.currentPeriodEnd,
      firstBilledAt: input.firstBilledAt ?? null,
      nextBilledAt: input.nextBilledAt ?? null,
      canceledAt: input.canceledAt ?? null,
    },
    create: {
      organizationId: input.org.id,
      billingCustomerId: input.customerId,
      providerId: input.provider.id,
      providerSubscriptionId: input.providerSubscriptionId,
      planId: input.plan.id,
      planPriceId: input.planPrice.id,
      status: input.status,
      providerStatus: input.providerStatus,
      currency: input.planPrice.currency,
      amount: input.planPrice.amount,
      billingInterval: input.planPrice.billingInterval,
      billingIntervalCount: input.planPrice.billingIntervalCount,
      startedAt: input.startedAt,
      trialStart: input.trialStart ?? null,
      trialEnd: input.trialEnd ?? null,
      currentPeriodStart: input.currentPeriodStart,
      currentPeriodEnd: input.currentPeriodEnd,
      firstBilledAt: input.firstBilledAt ?? null,
      nextBilledAt: input.nextBilledAt ?? null,
      canceledAt: input.canceledAt ?? null,
    },
  });
}

export async function seedExampleSubscriptions(
  prisma: PrismaClient,
  input: SeedExampleSubscriptionsInput,
): Promise<SeededExampleSubscriptions> {
  const { provider, pharmacyOrg, supplierOrg1, supplierOrg2 } = input;

  // ─── Active subscription ─────────────────────────────────────────────
  // HealthCare Pharmacy on Pharmacy Pro (monthly), mid-cycle.
  const pharmacy = await resolvePlan(prisma, provider, 'PHARMACY', 'Pharmacy Pro');
  const pharmacyCustomer = await upsertCustomer(
    prisma,
    provider,
    pharmacyOrg,
    'ctm_demo_pharmacy_pro',
  );
  const activeSubscription = await createSubscription(prisma, {
    provider,
    org: pharmacyOrg,
    customerId: pharmacyCustomer.id,
    providerSubscriptionId: 'sub_demo_pharmacy_pro',
    plan: pharmacy.plan,
    planPrice: pharmacy.monthlyPrice,
    status: 'ACTIVE',
    providerStatus: 'active',
    startedAt: daysFromNow(-60),
    currentPeriodStart: daysFromNow(-15),
    currentPeriodEnd: daysFromNow(15),
    firstBilledAt: daysFromNow(-30),
    nextBilledAt: daysFromNow(15),
  });

  // ─── Trial subscription ──────────────────────────────────────────────
  // MedSupply Inc. on Supplier Pro, 10 days into a 14-day trial.
  const supplier = await resolvePlan(prisma, provider, 'SUPPLIER', 'Supplier Pro');
  const trialCustomer = await upsertCustomer(
    prisma,
    provider,
    supplierOrg1,
    'ctm_demo_supplier_trial',
  );
  const trialSubscription = await createSubscription(prisma, {
    provider,
    org: supplierOrg1,
    customerId: trialCustomer.id,
    providerSubscriptionId: 'sub_demo_supplier_trial',
    plan: supplier.plan,
    planPrice: supplier.monthlyPrice,
    status: 'TRIALING',
    providerStatus: 'trialing',
    startedAt: daysFromNow(-10),
    trialStart: daysFromNow(-10),
    trialEnd: daysFromNow(4),
    currentPeriodStart: daysFromNow(-10),
    currentPeriodEnd: daysFromNow(4),
  });

  // ─── Expired subscription ────────────────────────────────────────────
  // PharmaDistributors Ltd. canceled; billing period ended 20 days ago.
  const expiredSupplier = await resolvePlan(prisma, provider, 'SUPPLIER', 'Supplier Pro');
  const expiredCustomer = await upsertCustomer(
    prisma,
    provider,
    supplierOrg2,
    'ctm_demo_supplier_expired',
  );
  const expiredSubscription = await createSubscription(prisma, {
    provider,
    org: supplierOrg2,
    customerId: expiredCustomer.id,
    providerSubscriptionId: 'sub_demo_supplier_expired',
    plan: expiredSupplier.plan,
    planPrice: expiredSupplier.monthlyPrice,
    status: 'CANCELED',
    providerStatus: 'canceled',
    startedAt: daysFromNow(-90),
    currentPeriodStart: daysFromNow(-50),
    currentPeriodEnd: daysFromNow(-20),
    firstBilledAt: daysFromNow(-60),
    nextBilledAt: daysFromNow(-20),
    canceledAt: daysFromNow(-20),
  });

  console.log(
    '    ✓ Subscriptions: ACTIVE (healthcare-pharmacy), TRIALING (medsupply), CANCELED/expired (pharmadist)',
  );
  console.log(
    '    ✓ evergreen-pharmacy has NO subscription (upsell demo)',
  );

  return { activeSubscription, trialSubscription, expiredSubscription };
}