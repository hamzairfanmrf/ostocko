import type { PrismaClient, OrganizationType, BillingInterval, TrialDurationUnit } from '../../src/prisma/generated/client.js';

export interface SeededBilling {
  provider: unknown;
  features: Array<{ id: string; key: string }>;
}

const FEATURE_REGISTRY: Array<{
  key: string;
  name: string;
  description: string;
  supportsLimit: boolean;
  applicableOrgTypes: OrganizationType[];
}> = [
  {
    key: 'rfq',
    name: 'RFQs',
    description: 'Create and manage requests for quotation',
    supportsLimit: true,
    applicableOrgTypes: ['PHARMACY'],
  },
  {
    key: 'quotation',
    name: 'Quotations',
    description: 'Receive and manage supplier quotations',
    supportsLimit: true,
    applicableOrgTypes: ['PHARMACY', 'SUPPLIER'],
  },
  {
    key: 'quotation_comparison',
    name: 'Quotation Comparison',
    description: 'Compare supplier quotations side by side',
    supportsLimit: false,
    applicableOrgTypes: ['PHARMACY'],
  },
  {
    key: 'supplier_management',
    name: 'Supplier Management',
    description: 'Manage platform and external suppliers',
    supportsLimit: true,
    applicableOrgTypes: ['PHARMACY'],
  },
  {
    key: 'purchase_orders',
    name: 'Purchase Orders',
    description: 'Generate and manage purchase orders',
    supportsLimit: false,
    applicableOrgTypes: ['PHARMACY'],
  },
  {
    key: 'catalog_import',
    name: 'Catalog Import',
    description: 'Import external supplier product catalogs',
    supportsLimit: true,
    applicableOrgTypes: ['PHARMACY', 'SUPPLIER'],
  },
  {
    key: 'supplier_products',
    name: 'Supplier Products',
    description: 'Active supplier catalog products visible to pharmacies',
    supportsLimit: true,
    applicableOrgTypes: ['SUPPLIER'],
  },
  {
    key: 'urgent_order',
    name: 'Urgent Orders',
    description: 'Create and manage urgent orders with priority handling',
    supportsLimit: true,
    applicableOrgTypes: ['PHARMACY'],
  },
  {
    key: 'urgent_order_quotation',
    name: 'Urgent Order Quotations',
    description: 'Receive and submit quotations for urgent orders',
    supportsLimit: true,
    applicableOrgTypes: ['SUPPLIER'],
  },
];

/**
 * Idempotent seed of the backend-owned feature registry and the billing
 * provider registry. Never duplicates providers or features.
 *
 * Providers are seeded like features: the backend owns the registry, the admin
 * API only updates metadata (name, status, default flag). Credentials are never
 * stored — they come from environment variables keyed per environment. One row
 * per (providerKey, environment) so Paddle has a sandbox instance and a
 * production instance; enabling a mode is flipping that row's status.
 */
export async function seedBilling(
  prisma: PrismaClient,
  opts: { development?: boolean } = {},
): Promise<SeededBilling> {
  console.log('  → Seeding billing foundation...');

  const provider = await prisma.billingProvider.upsert({
    where: {
      providerKey_environment: { providerKey: 'paddle', environment: 'sandbox' },
    },
    update: { status: 'ACTIVE', isDefault: true, name: 'Paddle Sandbox' },
    create: {
      name: 'Paddle Sandbox',
      providerKey: 'paddle',
      environment: 'sandbox',
      status: 'ACTIVE',
      isDefault: true,
    },
  });

  await prisma.billingProvider.upsert({
    where: {
      providerKey_environment: { providerKey: 'paddle', environment: 'production' },
    },
    update: { status: 'ACTIVE', isDefault: false, name: 'Paddle Live' },
    create: {
      name: 'Paddle Live',
      providerKey: 'paddle',
      environment: 'production',
      status: 'ACTIVE',
      isDefault: false,
    },
  });

  const features: Array<{ id: string; key: string }> = [];
  for (const f of FEATURE_REGISTRY) {
    const feature = await prisma.feature.upsert({
      where: { key: f.key },
      update: {
        name: f.name,
        description: f.description,
        status: 'ACTIVE',
        supportsLimit: f.supportsLimit,
        applicableOrgTypes: f.applicableOrgTypes,
      },
      create: {
        key: f.key,
        name: f.name,
        description: f.description,
        status: 'ACTIVE',
        supportsLimit: f.supportsLimit,
        applicableOrgTypes: f.applicableOrgTypes,
      },
    });
    features.push({ id: feature.id, key: feature.key });
  }

  // Production-grade plans (Starter / Pro / Enterprise) – always seeded, idempotent and safe for prod.
  await seedProductionPlans(prisma, provider.id, features);

  if (opts.development) {
    await seedExamplePlans(prisma, provider.id, features);
  }

  console.log(
    `    ✓ Providers: paddle/sandbox (default) + paddle/production`,
  );
  console.log(`    ✓ Features: ${features.length} (rfq, quotation, comparison, ...)`);
  return { provider, features };
}

async function seedProductionPlans(
  prisma: PrismaClient,
  providerId: string,
  features: Array<{ id: string; key: string }>,
): Promise<void> {
  const byKey = new Map(features.map((f) => [f.key, f.id]));

  const ensurePlan = async (
    name: string,
    organizationType: OrganizationType,
    displayOrder: number,
    trial?: { duration: number; durationUnit: TrialDurationUnit },
  ) => {
    const existing = await prisma.plan.findFirst({ where: { name, organizationType } });
    if (existing) {
      // Keep existing displayOrder/trial in sync for professional tiering
      await prisma.plan.update({
        where: { id: existing.id },
        data: {
          displayOrder,
          allowTrial: !!trial,
          trialDuration: trial?.duration ?? null,
          trialDurationUnit: trial?.durationUnit ?? null,
          status: 'ACTIVE',
        },
      });
      if (trial) await ensureTrial(existing.id, trial);
      return existing;
    }
    const created = await prisma.plan.create({
      data: {
        name,
        organizationType,
        status: 'ACTIVE',
        displayOrder,
        allowTrial: !!trial,
        trialDuration: trial?.duration ?? null,
        trialDurationUnit: trial?.durationUnit ?? null,
      },
    });
    if (trial) await ensureTrial(created.id, trial);
    return created;
  };

  const ensureTrial = async (planId: string, trial: { duration: number; durationUnit: TrialDurationUnit }) => {
    const existing = await prisma.planTrial.findFirst({ where: { planId, priority: 0 } });
    if (!existing) {
      await prisma.planTrial.create({
        data: { planId, name: '14-day trial', duration: trial.duration, durationUnit: trial.durationUnit, priority: 0, status: 'ACTIVE' },
      });
    }
  };

  const ensurePrice = async (planId: string, currency: string, amount: number, billingInterval: BillingInterval) => {
    const existing = await prisma.planPrice.findFirst({ where: { planId, providerId, currency, billingInterval } });
    if (!existing) {
      await prisma.planPrice.create({ data: { planId, providerId, currency, amount, billingInterval, billingIntervalCount: 1, status: 'ACTIVE' } });
    }
  };

  const ensureFeatures = async (planId: string, config: Array<{ key: string; limit?: number | null }>) => {
    for (const c of config) {
      const featureId = byKey.get(c.key);
      if (!featureId) continue;
      const existing = await prisma.planFeature.findFirst({ where: { planId, featureId } });
      if (!existing) {
        await prisma.planFeature.create({ data: { planId, featureId, limit: c.limit ?? null } });
      } else if (existing.limit !== (c.limit ?? null)) {
        await prisma.planFeature.update({ where: { id: existing.id }, data: { limit: c.limit ?? null } });
      }
    }
  };

  // ── PHARMACY ──────────────────────────────────────────────────────────
  const phStarter = await ensurePlan('Pharmacy Starter', 'PHARMACY', 1, { duration: 14, durationUnit: 'day' as const });
  await ensurePrice(phStarter.id, 'USD', 2900, 'month');
  await ensurePrice(phStarter.id, 'USD', 29000, 'year');
  await ensureFeatures(phStarter.id, [
    { key: 'rfq', limit: 50 },
    { key: 'quotation', limit: 100 },
    { key: 'quotation_comparison' },
    { key: 'supplier_management', limit: 25 },
    { key: 'urgent_order', limit: 30 },
  ]);

  const phPro = await ensurePlan('Pharmacy Pro', 'PHARMACY', 2, { duration: 14, durationUnit: 'day' as const });
  await ensurePrice(phPro.id, 'USD', 7900, 'month');
  await ensurePrice(phPro.id, 'USD', 79000, 'year');
  await ensureFeatures(phPro.id, [
    { key: 'rfq', limit: 250 },
    { key: 'quotation', limit: 300 },
    { key: 'quotation_comparison' },
    { key: 'supplier_management', limit: 100 },
    { key: 'purchase_orders' },
    { key: 'catalog_import', limit: 20 },
    { key: 'urgent_order', limit: 150 },
  ]);

  const phEnterprise = await ensurePlan('Pharmacy Enterprise', 'PHARMACY', 3);
  await ensurePrice(phEnterprise.id, 'USD', 14900, 'month');
  await ensurePrice(phEnterprise.id, 'USD', 149000, 'year');
  await ensureFeatures(phEnterprise.id, [
    { key: 'rfq', limit: null },
    { key: 'quotation', limit: null },
    { key: 'quotation_comparison' },
    { key: 'supplier_management', limit: null },
    { key: 'purchase_orders' },
    { key: 'catalog_import', limit: null },
    { key: 'urgent_order', limit: null },
  ]);

  // ── SUPPLIER ──────────────────────────────────────────────────────────
  const suStarter = await ensurePlan('Supplier Starter', 'SUPPLIER', 1, { duration: 14, durationUnit: 'day' as const });
  await ensurePrice(suStarter.id, 'USD', 1900, 'month');
  await ensurePrice(suStarter.id, 'USD', 19000, 'year');
  await ensureFeatures(suStarter.id, [
    { key: 'quotation', limit: 100 },
    { key: 'catalog_import', limit: 5 },
    { key: 'supplier_products', limit: 500 },
    { key: 'urgent_order_quotation', limit: 30 },
  ]);

  const suPro = await ensurePlan('Supplier Pro', 'SUPPLIER', 2, { duration: 14, durationUnit: 'day' as const });
  await ensurePrice(suPro.id, 'USD', 5900, 'month');
  await ensurePrice(suPro.id, 'USD', 59000, 'year');
  await ensureFeatures(suPro.id, [
    { key: 'quotation', limit: 500 },
    { key: 'catalog_import', limit: 20 },
    { key: 'supplier_products', limit: 2000 },
    { key: 'urgent_order_quotation', limit: 150 },
  ]);

  const suEnterprise = await ensurePlan('Supplier Enterprise', 'SUPPLIER', 3);
  await ensurePrice(suEnterprise.id, 'USD', 12900, 'month');
  await ensurePrice(suEnterprise.id, 'USD', 129000, 'year');
  await ensureFeatures(suEnterprise.id, [
    { key: 'quotation', limit: null },
    { key: 'catalog_import', limit: null },
    { key: 'supplier_products', limit: null },
    { key: 'urgent_order_quotation', limit: null },
  ]);

  console.log('    ✓ Production plans: Pharmacy Starter/Pro/Enterprise + Supplier Starter/Pro/Enterprise (professional tiering, yearly + monthly, 14-day trial on Starter/Pro)');
}

async function seedExamplePlans(
  prisma: PrismaClient,
  providerId: string,
  features: Array<{ id: string; key: string }>,
): Promise<void> {
  const byKey = new Map(features.map((f) => [f.key, f.id]));
  const makePlan = async (
    name: string,
    organizationType: OrganizationType,
    trial?: { duration: number; durationUnit: TrialDurationUnit },
  ) => {
    const existing = await prisma.plan.findFirst({
      where: { name, organizationType },
    });
    if (existing) {
      await addTrial(existing.id, trial);
      return existing;
    }
    const created = await prisma.plan.create({
      data: {
        name,
        organizationType,
        status: 'ACTIVE',
        displayOrder: 10,
        allowTrial: !!trial,
        trialDuration: trial?.duration ?? null,
        trialDurationUnit: trial?.durationUnit ?? null,
      },
    });
    await addTrial(created.id, trial);
    return created;
  };

  const addTrial = async (
    planId: string,
    trial?: { duration: number; durationUnit: TrialDurationUnit },
  ) => {
    if (!trial) return;
    const existing = await prisma.planTrial.findFirst({
      where: { planId, priority: 0 },
    });
    if (!existing) {
      await prisma.planTrial.create({
        data: {
          planId,
          name: 'Default trial',
          duration: trial.duration,
          durationUnit: trial.durationUnit,
          priority: 0,
          status: 'ACTIVE',
        },
      });
    }
  };

  const addPrice = async (
    planId: string,
    currency: string,
    amount: number,
    billingInterval: BillingInterval,
  ) => {
    const existing = await prisma.planPrice.findFirst({
      where: { planId, providerId, currency, billingInterval },
    });
    if (!existing) {
      await prisma.planPrice.create({
        data: {
          planId,
          providerId,
          currency,
          amount,
          billingInterval,
          billingIntervalCount: 1,
          status: 'ACTIVE',
        },
      });
    }
  };

  const attachFeatures = async (
    planId: string,
    config: Array<{ key: string; limit?: number | null }>,
  ) => {
    const existing = await prisma.planFeature.count({ where: { planId } });
    if (existing > 0) return;
    const rows = config
      .map((c) => ({ featureId: byKey.get(c.key), limit: c.limit ?? null }))
      .filter((r): r is { featureId: string; limit: number | null } => !!r.featureId)
      .map((r) => ({
        planId,
        featureId: r.featureId,
        limit: r.limit,
      }));
    if (rows.length > 0) {
      await prisma.planFeature.createMany({ data: rows });
    }
  };

  const pharmacyStarter = await makePlan('Pharmacy Starter', 'PHARMACY', {
    duration: 14,
    durationUnit: 'day' as const,
  });
  await addPrice(pharmacyStarter.id, 'USD', 2900, 'month');
  await addPrice(pharmacyStarter.id, 'USD', 29000, 'year');
  await attachFeatures(pharmacyStarter.id, [
    { key: 'rfq', limit: 50 },
    { key: 'quotation', limit: 50 },
    { key: 'quotation_comparison' },
    { key: 'urgent_order', limit: 20 },
  ]);

  const pharmacyPro = await makePlan('Pharmacy Pro', 'PHARMACY', {
    duration: 14,
    durationUnit: 'day' as const,
  });
  await addPrice(pharmacyPro.id, 'USD', 4900, 'month');
  await addPrice(pharmacyPro.id, 'USD', 49000, 'year');
  await attachFeatures(pharmacyPro.id, [
    { key: 'rfq', limit: 500 },
    { key: 'quotation', limit: 500 },
    { key: 'quotation_comparison' },
    { key: 'supplier_management', limit: 50 },
    { key: 'purchase_orders' },
    { key: 'urgent_order', limit: 200 },
  ]);

  const supplierPro = await makePlan('Supplier Pro', 'SUPPLIER');
  await addPrice(supplierPro.id, 'USD', 2500, 'month');
  await addPrice(supplierPro.id, 'USD', 25000, 'year');
  await attachFeatures(supplierPro.id, [
    { key: 'rfq', limit: 500 },
    { key: 'quotation', limit: 500 },
    { key: 'supplier_management' },
    { key: 'catalog_import', limit: 5 },
    { key: 'supplier_products', limit: 500 },
    { key: 'urgent_order_quotation', limit: 35 },
  ]);

  const pharmacyBasic = await makePlan('Pharmacy Basic', 'PHARMACY');
  await addPrice(pharmacyBasic.id, 'USD', 1900, 'month');
  await attachFeatures(pharmacyBasic.id, [
    { key: 'rfq', limit: 10 },
    { key: 'urgent_order', limit: 5 },
  ]);

  const pharmacyEnterprise = await makePlan('Pharmacy Enterprise', 'PHARMACY');
  await addPrice(pharmacyEnterprise.id, 'USD', 14900, 'month');
  await attachFeatures(pharmacyEnterprise.id, [
    { key: 'rfq', limit: null },      // null = unlimited
    { key: 'quotation', limit: null },
    { key: 'quotation_comparison' },
    { key: 'supplier_management', limit: null },
    { key: 'purchase_orders' },
    { key: 'urgent_order', limit: null },
  ]);

  const supplierBasic = await makePlan('Supplier Basic', 'SUPPLIER');
  await addPrice(supplierBasic.id, 'USD', 900, 'month');
  await attachFeatures(supplierBasic.id, [
    { key: 'quotation', limit: 10 },
    { key: 'catalog_import', limit: 1 },
    { key: 'supplier_products', limit: 200 },
    { key: 'urgent_order_quotation', limit: 5 },
  ]);

  const supplierEnterprise = await makePlan('Supplier Enterprise', 'SUPPLIER');
  await addPrice(supplierEnterprise.id, 'USD', 7900, 'month');
  await attachFeatures(supplierEnterprise.id, [
    { key: 'quotation', limit: null },
    { key: 'catalog_import', limit: null },
    { key: 'supplier_products', limit: null },
    { key: 'urgent_order_quotation', limit: null },
  ]);

  console.log('    ✓ Example plans: Pharmacy Starter, Pharmacy Basic, Pharmacy Pro, Pharmacy Enterprise, Supplier Basic, Supplier Pro, Supplier Enterprise');
}