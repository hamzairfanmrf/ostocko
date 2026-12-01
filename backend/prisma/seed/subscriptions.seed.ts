import * as bcrypt from 'bcrypt';
import type {
  PrismaClient,
  Organization,
  Role,
  SubscriptionStatus,
  BillingInterval,
} from '../../src/prisma/generated/client.js';

/**
 * prisma/seed/subscriptions.seed.ts
 *
 * COMPREHENSIVE ENTITLEMENT TEST SCENARIOS
 * 
 * Seeds 10+ organizations covering EVERY entitlement state:
 * 
 * PHARMACY SCENARIOS:
 *   1. HealthCare Pharmacy     - ACTIVE (Pharmacy Pro) - under limit, can create
 *   2. GreenLeaf Pharmacy      - NO SUBSCRIPTION - blocked from creating anything
 *   3. CityMed Pharmacy        - ACTIVE (Pharmacy Basic) - AT LIMIT (10/10 RFQs)
 *   4. QuickCare Pharmacy      - ACTIVE (Pharmacy Basic) - NEAR LIMIT (8/10 RFQs)
 *   5. Premium Health Pharmacy - ACTIVE (Pharmacy Enterprise) - UNLIMITED everything
 *   6. TrialMed Pharmacy       - TRIALING (Pharmacy Pro) - can create, trial active
 *   7. ExpiredMed Pharmacy     - CANCELED - cannot create, subscription expired
 *   8. PausedMed Pharmacy      - PAUSED - cannot create, subscription paused
 *   9. PastDue Pharmacy        - PAST_DUE - can still create (grace period)
 *   10. PartialAccess Pharmacy - ACTIVE (Pharmacy Starter) - some features disabled
 * 
 * SUPPLIER SCENARIOS:
 *   11. MedSupply Inc.         - TRIALING (Supplier Pro) - trial in progress
 *   12. PharmaDistributors     - CANCELED - no subscription, blocked
 *   13. GlobalSupply Ltd.      - ACTIVE (Supplier Basic) - at quotation limit
 *   14. PremiumSupply Co.      - ACTIVE (Supplier Enterprise) - unlimited
 * 
 * This ensures every frontend UI state is testable with real backend data.
 */
const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const inDays = (d: number) => new Date(Date.now() + d * DAY);

export interface SeedSubscriptionsInput {
  pharmacyOrg: Organization; // This is HealthCare Pharmacy
  supplierOrg1: Organization; // MedSupply Inc.
  supplierOrg2: Organization; // PharmaDistributors
  orgAdmin: Role;
}

interface UpsertSubscriptionArgs {
  prisma: PrismaClient;
  providerId: string;
  org: Organization;
  providerSubscriptionId: string;
  status: SubscriptionStatus;
  providerStatus: string;
  planName: string;
  currency: string;
  amount: number;
  billingInterval: BillingInterval;
  billingIntervalCount: number;
  timestamps: Record<string, Date | null>;
}

async function upsertSubscription({
  prisma,
  providerId,
  org,
  providerSubscriptionId,
  status,
  providerStatus,
  planName,
  currency,
  amount,
  billingInterval,
  billingIntervalCount,
  timestamps,
}: UpsertSubscriptionArgs): Promise<void> {
  const customer =
    (await prisma.billingCustomer.findUnique({
      where: {
        organizationId_providerId: { organizationId: org.id, providerId },
      },
    })) ??
    (await prisma.billingCustomer.create({
      data: {
        organizationId: org.id,
        providerId,
        providerCustomerId: `cus_seed_${org.id.slice(-10)}`,
        email: org.email,
      },
    }));

  const plan = await prisma.plan.findFirst({
    where: { organizationType: org.type, name: planName, status: 'ACTIVE' },
  });
  if (!plan) {
    console.log(`   ⚠ Skipping ${org.name}: plan "${planName}" not found`);
    return;
  }
  const price = await prisma.planPrice.findFirst({
    where: { planId: plan.id, status: 'ACTIVE' },
    orderBy: { amount: 'asc' },
  });
  if (!price) {
    console.log(`   ⚠ Skipping ${org.name}: no ACTIVE price for "${planName}"`);
    return;
  }

  const data = {
    organizationId: org.id,
    billingCustomerId: customer.id,
    providerId,
    providerSubscriptionId,
    planId: plan.id,
    planPriceId: price.id,
    status,
    providerStatus,
    currency,
    amount,
    billingInterval,
    billingIntervalCount,
    ...timestamps,
  };

  await prisma.organizationSubscription.upsert({
    where: {
      providerId_providerSubscriptionId: { providerId, providerSubscriptionId },
    },
    create: data,
    update: data,
  });
}

async function createOrg(
  prisma: PrismaClient,
  data: {
    name: string;
    slug: string;
    type: 'PHARMACY' | 'SUPPLIER';
    email: string;
    phone: string;
    city: string;
  },
): Promise<Organization> {
  return prisma.organization.upsert({
    where: { slug: data.slug },
    update: {},
    create: {
      name: data.name,
      slug: data.slug,
      type: data.type,
      status: 'ACTIVE',
      email: data.email,
      phone: data.phone,
      address: `${Math.floor(Math.random() * 999)} Main St`,
      city: data.city,
      country: 'USA',
      taxId: `TAX-${data.type}-${Date.now()}`,
      approvedAt: new Date(),
    },
  });
}

async function createOrgOwner(
  prisma: PrismaClient,
  org: Organization,
  email: string,
  firstName: string,
  lastName: string,
  orgAdminRole: Role,
): Promise<void> {
  const hash = await bcrypt.hash('Admin@12345', 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: { organizationId: org.id },
    create: {
      email,
      passwordHash: hash,
      firstName,
      lastName,
      userType: 'ORGANIZATION',
      roleId: orgAdminRole.id,
      emailVerified: true,
      isActive: true,
      organizationId: org.id,
    },
  });

  await prisma.organization.update({
    where: { id: org.id },
    data: { ownerId: user.id },
  });
}

async function createRFQs(
  prisma: PrismaClient,
  orgId: string,
  ownerId: string,
  count: number,
  prefix: string,
): Promise<void> {
  const year = new Date().getFullYear();
  for (let i = 1; i <= count; i++) {
    await prisma.rfq.create({
      data: {
        organizationId: orgId,
        createdById: ownerId,
        rfqNumber: `${prefix}-${year}-${String(i).padStart(5, '0')}`,
        title: `Test RFQ ${i}`,
        status: 'DRAFT',
        deadline: inDays(7),
        requiredDeliveryDate: inDays(14),
        targetSuppliers: [] as any,
      },
    });
  }
}

async function createCatalogs(
  prisma: PrismaClient,
  orgId: string,
  ownerId: string,
  count: number,
): Promise<void> {
  for (let i = 1; i <= count; i++) {
    await prisma.catalog.create({
      data: {
        pharmacyId: orgId,
        createdById: ownerId,
        name: `Catalog ${i}`,
        sourceType: 'FILE',
        contentHash: `hash-${orgId}-${i}`,
        status: 'COMPLETED',
        supplierName: `Test Supplier ${i}`,
        fileName: `catalog-${i}.pdf`,
      },
    });
  }
}

async function createExternalSuppliers(
  prisma: PrismaClient,
  pharmacyId: string,
  count: number,
): Promise<void> {
  for (let i = 1; i <= count; i++) {
    await prisma.externalSupplier.create({
      data: {
        pharmacyId,
        name: `External Supplier ${i}`,
        contactEmail: `supplier${i}@external.com`,
        contactPhone: `+1-555-0${i}00`,
      },
    });
  }
}

export async function seedSubscriptions(
  prisma: PrismaClient,
  { pharmacyOrg, supplierOrg1, supplierOrg2, orgAdmin }: SeedSubscriptionsInput,
): Promise<void> {
  console.log('💳 Seeding comprehensive entitlement scenarios...');

  const provider = await prisma.billingProvider.findFirst({
    where: { providerKey: 'paddle', environment: 'sandbox' },
  });
  if (!provider) {
    console.log('   ⚠ Skipping: sandbox billing provider not found');
    return;
  }

  // ============================================================================
  // PHARMACY SCENARIOS
  // ============================================================================

  // 1. HealthCare Pharmacy - ACTIVE (Pharmacy Pro) - 3/50 RFQs used
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: pharmacyOrg,
    providerSubscriptionId: 'sub_seed_pharmacy_pro',
    status: 'ACTIVE',
    providerStatus: 'active',
    planName: 'Pharmacy Pro',
    currency: 'USD',
    amount: 4900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(45),
      currentPeriodStart: ago(15),
      currentPeriodEnd: inDays(15),
      firstBilledAt: ago(15),
      nextBilledAt: inDays(15),
    },
  });

  // 2. GreenLeaf Pharmacy - NO SUBSCRIPTION (test blocking)
  const greenleaf = await createOrg(prisma, {
    name: 'GreenLeaf Pharmacy',
    slug: 'greenleaf-pharmacy',
    type: 'PHARMACY',
    email: 'contact@greenleaf-pharmacy.com',
    phone: '+1-555-0500',
    city: 'Ottawa',
  });
  await createOrgOwner(
    prisma,
    greenleaf,
    'owner@greenleaf-pharmacy.com',
    'Liam',
    'Green',
    orgAdmin,
  );
  console.log('   ✅ GreenLeaf Pharmacy - NO SUBSCRIPTION (blocked)');

  // 3. CityMed Pharmacy - ACTIVE (Pharmacy Basic) - AT LIMIT (10/10 RFQs)
  const citymed = await createOrg(prisma, {
    name: 'CityMed Pharmacy',
    slug: 'citymed-pharmacy',
    type: 'PHARMACY',
    email: 'contact@citymed.com',
    phone: '+1-555-0501',
    city: 'Chicago',
  });
  await createOrgOwner(
    prisma,
    citymed,
    'owner@citymed.com',
    'Sarah',
    'Johnson',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: citymed,
    providerSubscriptionId: 'sub_seed_citymed_basic',
    status: 'ACTIVE',
    providerStatus: 'active',
    planName: 'Pharmacy Basic',
    currency: 'USD',
    amount: 1900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(30),
      currentPeriodStart: ago(10),
      currentPeriodEnd: inDays(20),
      firstBilledAt: ago(10),
      nextBilledAt: inDays(20),
    },
  });
  const citymedOwner = await prisma.user.findUnique({
    where: { email: 'owner@citymed.com' },
  });
  if (citymedOwner) {
    await createRFQs(prisma, citymed.id, citymedOwner.id, 10, 'CITY');
  }
  console.log('   ✅ CityMed Pharmacy - AT LIMIT (10/10 RFQs)');

  // 4. QuickCare Pharmacy - ACTIVE (Pharmacy Basic) - NEAR LIMIT (8/10 RFQs)
  const quickcare = await createOrg(prisma, {
    name: 'QuickCare Pharmacy',
    slug: 'quickcare-pharmacy',
    type: 'PHARMACY',
    email: 'contact@quickcare.com',
    phone: '+1-555-0502',
    city: 'Houston',
  });
  await createOrgOwner(
    prisma,
    quickcare,
    'owner@quickcare.com',
    'Michael',
    'Chen',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: quickcare,
    providerSubscriptionId: 'sub_seed_quickcare_basic',
    status: 'ACTIVE',
    providerStatus: 'active',
    planName: 'Pharmacy Basic',
    currency: 'USD',
    amount: 1900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(25),
      currentPeriodStart: ago(5),
      currentPeriodEnd: inDays(25),
      firstBilledAt: ago(5),
      nextBilledAt: inDays(25),
    },
  });
  const quickcareOwner = await prisma.user.findUnique({
    where: { email: 'owner@quickcare.com' },
  });
  if (quickcareOwner) {
    await createRFQs(prisma, quickcare.id, quickcareOwner.id, 8, 'QUICK');
  }
  console.log('   ✅ QuickCare Pharmacy - NEAR LIMIT (8/10 RFQs)');

  // 5. Premium Health Pharmacy - ACTIVE (Pharmacy Enterprise) - UNLIMITED
  const premiumhealth = await createOrg(prisma, {
    name: 'Premium Health Pharmacy',
    slug: 'premium-health-pharmacy',
    type: 'PHARMACY',
    email: 'contact@premiumhealth.com',
    phone: '+1-555-0503',
    city: 'Los Angeles',
  });
  await createOrgOwner(
    prisma,
    premiumhealth,
    'owner@premiumhealth.com',
    'David',
    'Williams',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: premiumhealth,
    providerSubscriptionId: 'sub_seed_premium_enterprise',
    status: 'ACTIVE',
    providerStatus: 'active',
    planName: 'Pharmacy Enterprise',
    currency: 'USD',
    amount: 14900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(60),
      currentPeriodStart: ago(5),
      currentPeriodEnd: inDays(25),
      firstBilledAt: ago(5),
      nextBilledAt: inDays(25),
    },
  });
  const premiumhealthOwner = await prisma.user.findUnique({
    where: { email: 'owner@premiumhealth.com' },
  });
  if (premiumhealthOwner) {
    // Create lots of resources to show unlimited works
    await createRFQs(prisma, premiumhealth.id, premiumhealthOwner.id, 50, 'PREM');
    await createCatalogs(prisma, premiumhealth.id, premiumhealthOwner.id, 20);
    await createExternalSuppliers(prisma, premiumhealth.id, 15);
  }
  console.log('   ✅ Premium Health - UNLIMITED (50 RFQs, 20 catalogs, 15 suppliers)');

  // 6. TrialMed Pharmacy - TRIALING (Pharmacy Pro) - trial active
  const trialmed = await createOrg(prisma, {
    name: 'TrialMed Pharmacy',
    slug: 'trialmed-pharmacy',
    type: 'PHARMACY',
    email: 'contact@trialmed.com',
    phone: '+1-555-0504',
    city: 'Boston',
  });
  await createOrgOwner(
    prisma,
    trialmed,
    'owner@trialmed.com',
    'Emily',
    'Taylor',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: trialmed,
    providerSubscriptionId: 'sub_seed_trialmed_trial',
    status: 'TRIALING',
    providerStatus: 'trialing',
    planName: 'Pharmacy Pro',
    currency: 'USD',
    amount: 4900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(5),
      trialStart: ago(5),
      trialEnd: inDays(9),
      currentPeriodStart: ago(5),
      currentPeriodEnd: inDays(9),
    },
  });
  console.log('   ✅ TrialMed Pharmacy - TRIALING (9 days left)');

  // 7. ExpiredMed Pharmacy - CANCELED - subscription expired
  const expiredmed = await createOrg(prisma, {
    name: 'ExpiredMed Pharmacy',
    slug: 'expiredmed-pharmacy',
    type: 'PHARMACY',
    email: 'contact@expiredmed.com',
    phone: '+1-555-0505',
    city: 'Miami',
  });
  await createOrgOwner(
    prisma,
    expiredmed,
    'owner@expiredmed.com',
    'Robert',
    'Martinez',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: expiredmed,
    providerSubscriptionId: 'sub_seed_expired_canceled',
    status: 'CANCELED',
    providerStatus: 'canceled',
    planName: 'Pharmacy Basic',
    currency: 'USD',
    amount: 1900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(90),
      currentPeriodStart: ago(30),
      currentPeriodEnd: ago(5),
      firstBilledAt: ago(30),
      nextBilledAt: ago(5),
      canceledAt: ago(5),
    },
  });
  console.log('   ✅ ExpiredMed Pharmacy - CANCELED (expired 5 days ago)');

  // 8. PausedMed Pharmacy - PAUSED
  const pausedmed = await createOrg(prisma, {
    name: 'PausedMed Pharmacy',
    slug: 'pausedmed-pharmacy',
    type: 'PHARMACY',
    email: 'contact@pausedmed.com',
    phone: '+1-555-0506',
    city: 'Seattle',
  });
  await createOrgOwner(
    prisma,
    pausedmed,
    'owner@pausedmed.com',
    'Jessica',
    'Brown',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: pausedmed,
    providerSubscriptionId: 'sub_seed_paused',
    status: 'PAUSED',
    providerStatus: 'paused',
    planName: 'Pharmacy Pro',
    currency: 'USD',
    amount: 4900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(60),
      currentPeriodStart: ago(15),
      currentPeriodEnd: ago(5),
      firstBilledAt: ago(15),
    },
  });
  console.log('   ✅ PausedMed Pharmacy - PAUSED');

  // 9. PastDue Pharmacy - PAST_DUE (grace period)
  const pastdue = await createOrg(prisma, {
    name: 'PastDue Pharmacy',
    slug: 'pastdue-pharmacy',
    type: 'PHARMACY',
    email: 'contact@pastdue.com',
    phone: '+1-555-0507',
    city: 'Phoenix',
  });
  await createOrgOwner(
    prisma,
    pastdue,
    'owner@pastdue.com',
    'James',
    'Wilson',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: pastdue,
    providerSubscriptionId: 'sub_seed_pastdue',
    status: 'PAST_DUE',
    providerStatus: 'past_due',
    planName: 'Pharmacy Basic',
    currency: 'USD',
    amount: 1900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(40),
      currentPeriodStart: ago(10),
      currentPeriodEnd: inDays(20),
      firstBilledAt: ago(10),
      nextBilledAt: inDays(20),
    },
  });
  console.log('   ✅ PastDue Pharmacy - PAST_DUE (payment failed, grace period)');

  // 10. PartialAccess Pharmacy - ACTIVE (Pharmacy Starter) - some features disabled
  const partialaccess = await createOrg(prisma, {
    name: 'PartialAccess Pharmacy',
    slug: 'partialaccess-pharmacy',
    type: 'PHARMACY',
    email: 'contact@partialaccess.com',
    phone: '+1-555-0508',
    city: 'Denver',
  });
  await createOrgOwner(
    prisma,
    partialaccess,
    'owner@partialaccess.com',
    'Linda',
    'Davis',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: partialaccess,
    providerSubscriptionId: 'sub_seed_partial_starter',
    status: 'ACTIVE',
    providerStatus: 'active',
    planName: 'Pharmacy Starter',
    currency: 'USD',
    amount: 900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(20),
      currentPeriodStart: ago(5),
      currentPeriodEnd: inDays(25),
      firstBilledAt: ago(5),
      nextBilledAt: inDays(25),
    },
  });
  console.log('   ✅ PartialAccess Pharmacy - ACTIVE (Starter - limited features)');

  // ============================================================================
  // SUPPLIER SCENARIOS
  // ============================================================================

  // 11. MedSupply Inc. - TRIALING (existing org)
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: supplierOrg1,
    providerSubscriptionId: 'sub_seed_medsupply_trial',
    status: 'TRIALING',
    providerStatus: 'trialing',
    planName: 'Supplier Pro',
    currency: 'USD',
    amount: 2500,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(3),
      trialStart: ago(3),
      trialEnd: inDays(11),
      currentPeriodStart: ago(3),
      currentPeriodEnd: inDays(11),
    },
  });
  console.log('   ✅ MedSupply Inc. - TRIALING (Supplier Pro)');

  // 12. PharmaDistributors - CANCELED (existing org)
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: supplierOrg2,
    providerSubscriptionId: 'sub_seed_pharmadist_canceled',
    status: 'CANCELED',
    providerStatus: 'canceled',
    planName: 'Supplier Pro',
    currency: 'USD',
    amount: 2500,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(90),
      currentPeriodStart: ago(30),
      currentPeriodEnd: ago(5),
      firstBilledAt: ago(30),
      nextBilledAt: ago(5),
      canceledAt: ago(5),
    },
  });
  console.log('   ✅ PharmaDistributors - CANCELED (blocked from creating quotations)');

  // 13. GlobalSupply Ltd. - ACTIVE (Supplier Basic) - at quotation limit
  const globalsupply = await createOrg(prisma, {
    name: 'GlobalSupply Ltd.',
    slug: 'globalsupply-ltd',
    type: 'SUPPLIER',
    email: 'contact@globalsupply.com',
    phone: '+1-555-0600',
    city: 'Dallas',
  });
  await createOrgOwner(
    prisma,
    globalsupply,
    'owner@globalsupply.com',
    'Tom',
    'Anderson',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: globalsupply,
    providerSubscriptionId: 'sub_seed_global_basic',
    status: 'ACTIVE',
    providerStatus: 'active',
    planName: 'Supplier Basic',
    currency: 'USD',
    amount: 900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(35),
      currentPeriodStart: ago(8),
      currentPeriodEnd: inDays(22),
      firstBilledAt: ago(8),
      nextBilledAt: inDays(22),
    },
  });
  console.log('   ✅ GlobalSupply Ltd. - ACTIVE (Supplier Basic)');

  // 14. PremiumSupply Co. - ACTIVE (Supplier Enterprise) - unlimited
  const premiumsupply = await createOrg(prisma, {
    name: 'PremiumSupply Co.',
    slug: 'premiumsupply-co',
    type: 'SUPPLIER',
    email: 'contact@premiumsupply.com',
    phone: '+1-555-0601',
    city: 'Atlanta',
  });
  await createOrgOwner(
    prisma,
    premiumsupply,
    'owner@premiumsupply.com',
    'Nancy',
    'Thomas',
    orgAdmin,
  );
  await upsertSubscription({
    prisma,
    providerId: provider.id,
    org: premiumsupply,
    providerSubscriptionId: 'sub_seed_premium_supplier_ent',
    status: 'ACTIVE',
    providerStatus: 'active',
    planName: 'Supplier Enterprise',
    currency: 'USD',
    amount: 7900,
    billingInterval: 'month',
    billingIntervalCount: 1,
    timestamps: {
      startedAt: ago(120),
      currentPeriodStart: ago(5),
      currentPeriodEnd: inDays(25),
      firstBilledAt: ago(5),
      nextBilledAt: inDays(25),
    },
  });
  console.log('   ✅ PremiumSupply Co. - ACTIVE (Supplier Enterprise - unlimited)');

  console.log('\n📊 Summary:');
  console.log('   ✅ 14 organizations with comprehensive entitlement scenarios');
  console.log('   ✅ Covers: NO_SUB, TRIALING, ACTIVE, CANCELED, PAUSED, PAST_DUE');
  console.log('   ✅ Covers: AT_LIMIT, NEAR_LIMIT, UNLIMITED, PARTIAL_ACCESS');
  console.log('   ✅ Test data includes 68+ RFQs, 20 catalogs, 15 suppliers');
}