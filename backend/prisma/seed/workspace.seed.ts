/**
 * prisma/seed/workspace.seed.ts
 *
 * Creates RFQ-00008 with 10 items + 5 suppliers (2 platform, 3 external)
 * and rich quotation data so the Procurement Intelligence Workspace
 * visualization is fully populated with every edge case:
 *   - FULL / PARTIAL / UNAVAILABLE / NOT_QUOTED coverage
 *   - Varying lead times and expiry dates
 *   - One supplier that does not submit at all
 */
import type { PrismaClient, Organization, User } from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const inDays = (d: number) => new Date(Date.now() + d * DAY);

interface SeedWorkspaceInput {
  pharmacyOrg: Organization;
  pharmacyOwner: User;
  supplierOrg1: Organization;
  supplierOrg2: Organization;
}

export async function seedWorkspaceData(
  prisma: PrismaClient,
  { pharmacyOrg, pharmacyOwner, supplierOrg1, supplierOrg2 }: SeedWorkspaceInput,
): Promise<void> {
  console.log('📊 Seeding workspace demo data (RFQ-00008)...');

  const year = new Date().getFullYear();
  const rfqNumber = `RFQ-${year}-00008`;
  const base = { organizationId: pharmacyOrg.id, createdById: pharmacyOwner.id };

  // Look up external suppliers
  const extSupplier1 = await prisma.externalSupplier.findFirst({
    where: { name: 'Global Pharma Corp', pharmacyId: pharmacyOrg.id },
  });
  const extSupplier2 = await prisma.externalSupplier.findFirst({
    where: { name: 'Local Medics Supply', pharmacyId: pharmacyOrg.id },
  });
  const extSupplier3 = await prisma.externalSupplier.findFirst({
    where: { name: 'Quality Rx Distributors', pharmacyId: pharmacyOrg.id },
  });

  // Create the RFQ with 10 diverse items
  const rfq = await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber,
      title: 'Q3 Comprehensive Pharmaceutical Supply',
      description:
        'Bulk pharmaceutical order covering essential medicines across multiple therapeutic categories. All suppliers invited.',
      status: 'SENT',
      deadline: inDays(5),
      requiredDeliveryDate: inDays(21),
      sentAt: ago(2),
      targetSuppliers: [
        supplierOrg1.id,
        supplierOrg2.id,
        ...(extSupplier1 ? [extSupplier1.id] : []),
        ...(extSupplier2 ? [extSupplier2.id] : []),
        ...(extSupplier3 ? [extSupplier3.id] : []),
      ],
      items: {
        create: [
          { productName: 'Amoxicillin 500mg Capsules', quantity: 1000 },
          { productName: 'Metformin 850mg Tablets', quantity: 2000 },
          { productName: 'Omeprazole 20mg Capsules', quantity: 1500 },
          { productName: 'Atorvastatin 10mg Tablets', quantity: 1200 },
          { productName: 'Salbutamol Inhaler 100mcg', quantity: 500 },
          { productName: 'Losartan 50mg Tablets', quantity: 800 },
          { productName: 'Vitamin D3 1000IU Softgels', quantity: 3000 },
          { productName: 'Cetirizine 10mg Tablets', quantity: 2000 },
          { productName: 'Amlodipine 5mg Tablets', quantity: 900 },
          { productName: 'Paracetamol 500mg Tablets', quantity: 5000 },
        ],
      },
    },
    include: { items: true },
  });

  const items = rfq.items;
  const itemByName = (name: string) => {
    const found = items.find((i) => i.productName === name);
    if (!found) throw new Error(`workspace.seed: item "${name}" not found`);
    return found;
  };

  // Create invitations for platform suppliers
  await prisma.supplierInvitation.createMany({
    data: [
      {
        rfqId: rfq.id,
        supplierOrgId: supplierOrg1.id,
        status: 'SUBMITTED',
        invitedAt: ago(2),
        viewedAt: ago(1.8),
        startedAt: ago(1.5),
        submittedAt: ago(0.5),
      },
      {
        rfqId: rfq.id,
        supplierOrgId: supplierOrg2.id,
        status: 'SUBMITTED',
        invitedAt: ago(2),
        viewedAt: ago(1.7),
        startedAt: ago(1.2),
        submittedAt: ago(0.3),
      },
    ],
  });

  // Create external supplier invitations
  const extInvitations: { id: string; supplierId: string; name: string }[] = [];
  for (const ext of [extSupplier1, extSupplier2, extSupplier3].filter(Boolean)) {
    const inv = await prisma.externalSupplierInvitation.create({
      data: {
        rfqId: rfq.id,
        externalSupplierId: ext!.id,
        status: ext === extSupplier3 ? 'INVITED' : 'SUBMITTED',
        token: crypto.randomUUID(),
        invitedAt: ago(2),
        ...(ext !== extSupplier3
          ? { submittedAt: ext === extSupplier1 ? ago(0.4) : ago(0.2) }
          : {}),
      },
      select: { id: true },
    });
    extInvitations.push({ id: inv.id, supplierId: ext!.id, name: ext!.name });
  }

  // ---------------------------------------------------------------------------
  // Quotation 1: MedSupply Inc. (platform) — quotes 8 of 10 items
  // Best overall price, good discounts, some bonus units
  // ---------------------------------------------------------------------------
  const supplier1User = await prisma.user.findUnique({
    where: { email: 'owner@medsupply.com' },
  });
  if (supplier1User) {
    await prisma.quotation.create({
      data: {
        rfqId: rfq.id,
        organizationId: supplier1User.organizationId!,
        createdById: supplier1User.id,
        version: 1,
        status: 'SUBMITTED',
        notes: 'Competitive pricing across most categories. Limited stock on cardiovascular drugs.',
        submittedAt: ago(0.5),
        items: {
          create: [
            {
              rfqItemId: itemByName('Amoxicillin 500mg Capsules').id,
              unitPrice: '0.35',
              discountPercent: '5.00',
              freeQuantity: 20,
              availableQuantity: 1000,
              leadTimeDays: 5,
              expiryDate: inDays(730),
              manufacturer: 'Cipla',
              moq: 100,
            },
            {
              rfqItemId: itemByName('Metformin 850mg Tablets').id,
              unitPrice: '0.08',
              discountPercent: '3.00',
              availableQuantity: 2000,
              leadTimeDays: 3,
              expiryDate: inDays(600),
              manufacturer: 'Merck',
              moq: 500,
            },
            {
              rfqItemId: itemByName('Omeprazole 20mg Capsules').id,
              unitPrice: '0.12',
              discountPercent: '8.00',
              freeQuantity: 30,
              promoQuantity: 50,
              availableQuantity: 1500,
              leadTimeDays: 4,
              expiryDate: inDays(540),
              manufacturer: 'AstraZeneca',
              moq: 200,
            },
            {
              rfqItemId: itemByName('Atorvastatin 10mg Tablets').id,
              unitPrice: '0.18',
              discountPercent: '10.00',
              freeQuantity: 15,
              availableQuantity: 1200,
              leadTimeDays: 7,
              expiryDate: inDays(480),
              manufacturer: 'Pfizer',
              moq: 300,
            },
            {
              rfqItemId: itemByName('Salbutamol Inhaler 100mcg').id,
              unitPrice: '2.50',
              discountPercent: '4.00',
              availableQuantity: 500,
              leadTimeDays: 10,
              expiryDate: inDays(365),
              manufacturer: 'GSK',
              moq: 50,
            },
            {
              rfqItemId: itemByName('Losartan 50mg Tablets').id,
              unitPrice: '0.10',
              availableQuantity: 800,
              leadTimeDays: 6,
              expiryDate: inDays(550),
              manufacturer: 'Novartis',
              moq: 200,
            },
            {
              rfqItemId: itemByName('Vitamin D3 1000IU Softgels').id,
              unitPrice: '0.05',
              discountPercent: '6.00',
              freeQuantity: 100,
              availableQuantity: 3000,
              leadTimeDays: 4,
              expiryDate: inDays(900),
              manufacturer: 'NatureMade',
              moq: 1000,
            },
            {
              rfqItemId: itemByName('Cetirizine 10mg Tablets').id,
              unitPrice: '0.04',
              discountPercent: '12.00',
              freeQuantity: 50,
              availableQuantity: 2000,
              leadTimeDays: 3,
              expiryDate: inDays(640),
              manufacturer: 'Johnson & Johnson',
              moq: 500,
            },
          ],
        },
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Quotation 2: PharmaDistributors Ltd. (platform) — quotes 7 of 10, 1 UNAVAILABLE
  // Best discount strategy — highest percentages + most free units
  // ---------------------------------------------------------------------------
  const supplier2User = await prisma.user.findUnique({
    where: { email: 'owner@pharmadist.com' },
  });
  if (supplier2User) {
    await prisma.quotation.create({
      data: {
        rfqId: rfq.id,
        organizationId: supplier2User.organizationId!,
        createdById: supplier2User.id,
        version: 1,
        status: 'SUBMITTED',
        notes: 'Strong on antibiotics and respiratory. Metformin currently backordered.',
        submittedAt: ago(0.3),
        items: {
          create: [
            {
              rfqItemId: itemByName('Amoxicillin 500mg Capsules').id,
              unitPrice: '0.38',
              discountPercent: '8.00',
              freeQuantity: 50,
              promoQuantity: 100,
              availableQuantity: 1000,
              leadTimeDays: 7,
              expiryDate: inDays(690),
              manufacturer: 'Sandoz',
              moq: 100,
            },
            {
              rfqItemId: itemByName('Metformin 850mg Tablets').id,
              unitPrice: '0.09',
              availableQuantity: 0,
              leadTimeDays: null,
              manufacturer: 'Merck',
            },
            {
              rfqItemId: itemByName('Omeprazole 20mg Capsules').id,
              unitPrice: '0.11',
              discountPercent: '15.00',
              freeQuantity: 40,
              availableQuantity: 1500,
              leadTimeDays: 5,
              expiryDate: inDays(510),
              manufacturer: 'Teva',
              moq: 300,
            },
            {
              rfqItemId: itemByName('Atorvastatin 10mg Tablets').id,
              unitPrice: '0.20',
              discountPercent: '10.00',
              freeQuantity: 25,
              availableQuantity: 1200,
              leadTimeDays: 8,
              expiryDate: inDays(500),
              manufacturer: 'Ranbaxy',
              moq: 200,
            },
            {
              rfqItemId: itemByName('Salbutamol Inhaler 100mcg').id,
              unitPrice: '2.30',
              discountPercent: '7.50',
              freeQuantity: 5,
              availableQuantity: 500,
              leadTimeDays: 12,
              expiryDate: inDays(400),
              manufacturer: 'Cipla',
              moq: 50,
            },
            {
              rfqItemId: itemByName('Losartan 50mg Tablets').id,
              unitPrice: '0.11',
              discountPercent: '5.00',
              availableQuantity: 800,
              leadTimeDays: 5,
              expiryDate: inDays(520),
              manufacturer: 'Torrent',
              moq: 200,
            },
            {
              rfqItemId: itemByName('Cetirizine 10mg Tablets').id,
              unitPrice: '0.05',
              discountPercent: '10.00',
              freeQuantity: 100,
              promoQuantity: 200,
              availableQuantity: 2000,
              leadTimeDays: 4,
              expiryDate: inDays(620),
              manufacturer: 'Dr. Reddy\'s',
              moq: 500,
            },
          ],
        },
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Quotation 3: Global Pharma Corp (external) — quotes 5 items, 1 PARTIAL
  // Lowest unit prices, far expiry dates (freshest stock), no bonus units
  // ---------------------------------------------------------------------------
  if (extSupplier1) {
    await prisma.quotation.create({
      data: {
        rfqId: rfq.id,
        externalSupplierId: extSupplier1.id,
        version: 1,
        status: 'SUBMITTED',
        notes: 'Specialized in antibiotics and pain management. Amoxicillin limited stock.',
        submittedAt: ago(0.4),
        items: {
          create: [
            {
              rfqItemId: itemByName('Amoxicillin 500mg Capsules').id,
              unitPrice: '0.32',
              discountPercent: '3.00',
              availableQuantity: 600,
              leadTimeDays: 10,
              expiryDate: inDays(820),
              manufacturer: 'Global Pharma',
              moq: 100,
              notes: 'Partial stock available, 600 units ready',
            },
            {
              rfqItemId: itemByName('Metformin 850mg Tablets').id,
              unitPrice: '0.07',
              discountPercent: '2.50',
              availableQuantity: 2000,
              leadTimeDays: 8,
              expiryDate: inDays(760),
              manufacturer: 'Global Pharma',
              moq: 500,
            },
            {
              rfqItemId: itemByName('Omeprazole 20mg Capsules').id,
              unitPrice: '0.13',
              availableQuantity: 1500,
              leadTimeDays: 6,
              expiryDate: inDays(700),
              manufacturer: 'Global Pharma',
              moq: 200,
            },
            {
              rfqItemId: itemByName('Atorvastatin 10mg Tablets').id,
              unitPrice: '0.16',
              discountPercent: '5.00',
              availableQuantity: 1200,
              leadTimeDays: 9,
              expiryDate: inDays(740),
              manufacturer: 'Global Pharma',
              moq: 300,
            },
            {
              rfqItemId: itemByName('Paracetamol 500mg Tablets').id,
              unitPrice: '0.03',
              discountPercent: '10.00',
              freeQuantity: 500,
              availableQuantity: 5000,
              leadTimeDays: 5,
              expiryDate: inDays(900),
              manufacturer: 'Global Pharma',
              moq: 1000,
            },
          ],
        },
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Quotation 4: Local Medics Supply (external) — quotes 4 items, all FULL
  // Mix of expiry dates — some within 6mo (red), some 6-12mo (orange)
  // ---------------------------------------------------------------------------
  if (extSupplier2) {
    await prisma.quotation.create({
      data: {
        rfqId: rfq.id,
        externalSupplierId: extSupplier2.id,
        version: 1,
        status: 'SUBMITTED',
        notes: 'Regional supplier focusing on GI, respiratory and supplements.',
        submittedAt: ago(0.2),
        items: {
          create: [
            {
              rfqItemId: itemByName('Omeprazole 20mg Capsules').id,
              unitPrice: '0.14',
              discountPercent: '5.00',
              availableQuantity: 1000,
              leadTimeDays: 3,
              expiryDate: inDays(140),
              manufacturer: 'Local Medics',
              moq: 200,
              notes: 'Expiring within 5 months — discounted pricing',
            },
            {
              rfqItemId: itemByName('Salbutamol Inhaler 100mcg').id,
              unitPrice: '2.75',
              discountPercent: '8.00',
              freeQuantity: 10,
              availableQuantity: 500,
              leadTimeDays: 4,
              expiryDate: inDays(100),
              manufacturer: 'Local Medics',
              moq: 50,
              notes: 'Near expiry — clearance pricing',
            },
            {
              rfqItemId: itemByName('Vitamin D3 1000IU Softgels').id,
              unitPrice: '0.06',
              discountPercent: '4.00',
              availableQuantity: 2000,
              leadTimeDays: 3,
              expiryDate: inDays(850),
              manufacturer: 'Local Medics',
              moq: 500,
            },
            {
              rfqItemId: itemByName('Amlodipine 5mg Tablets').id,
              unitPrice: '0.09',
              discountPercent: '6.00',
              freeQuantity: 20,
              availableQuantity: 500,
              leadTimeDays: 5,
              expiryDate: inDays(240),
              manufacturer: 'Local Medics',
              moq: 100,
            },
          ],
        },
      },
    });
  }

  // Quality Rx Distributors does NOT submit — remains NOT_QUOTED for everything

  console.log('   ✅ RFQ-00008 with 10 items, 5 suppliers, 4 quotations');
  console.log('   Coverage: FULL, PARTIAL, UNAVAILABLE, NOT_QUOTED all present');
  console.log('   Suppliers: MedSupply (8 items), PharmaDistributors (7),');
  console.log('   Global Pharma (5), Local Medics (4), Quality Rx (no quote)');
}
