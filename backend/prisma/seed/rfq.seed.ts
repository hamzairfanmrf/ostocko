/**
 * prisma/seed/rfq.seed.ts
 * Seeds RFQs covering every Phase 2.1 scenario so the API has realistic data
 * for each state and invitation outcome:
 *   00001 DRAFT     — no suppliers selected yet (bare draft)
 *   00002 DRAFT     — suppliers selected & saved, not yet sent
 *   00003 SENT      — invitations: one INVITED, one VIEWED; item with image
 *   00004 SENT      — invitations: one VIEWED, one DECLINED
 *   00005 IN_REVIEW — invitations: one SUBMITTED, one VIEWED (quote activity)
 *   00006 CLOSED    — was sent & worked, now closed
 *   00007 CANCELLED — abandoned draft
 */
import type { PrismaClient, Organization, User } from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const inDays = (d: number) => new Date(Date.now() + d * DAY);

interface SeedRfqInput {
  pharmacyOrg: Organization;
  pharmacyOwner: User;
  supplierOrg1: Organization;
  supplierOrg2: Organization;
}

export async function seedRfq(
  prisma: PrismaClient,
  { pharmacyOrg, pharmacyOwner, supplierOrg1, supplierOrg2 }: SeedRfqInput,
): Promise<void> {
  console.log('📦 Seeding RFQs (all scenarios)...');

  const year = new Date().getFullYear();
  const n = (seq: number) => `RFQ-${year}-${String(seq).padStart(5, '0')}`;
  const base = { organizationId: pharmacyOrg.id, createdById: pharmacyOwner.id };

  // 00001 — DRAFT, no suppliers yet
  await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber: n(1),
      title: 'Monthly Medication Restock',
      description: 'Regular monthly restock of essential medications',
      status: 'DRAFT',
      requiredDeliveryDate: inDays(14),
      targetSuppliers: [],
      items: {
        create: [
          { productName: 'Paracetamol 500mg', quantity: 1000, specifications: 'Blister pack' },
          { productName: 'Ibuprofen 400mg', quantity: 750 },
        ],
      },
    },
  });

  // 00002 — DRAFT, suppliers selected & saved (not sent)
  await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber: n(2),
      title: 'Antibiotics Quarterly Order',
      description: 'Draft prepared, suppliers chosen, sending next week',
      status: 'DRAFT',
      deadline: inDays(10),
      requiredDeliveryDate: inDays(20),
      targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
      items: {
        create: [
          { productName: 'Amoxicillin 250mg', quantity: 500, notes: 'Prefer 24-month shelf life' },
          { productName: 'Azithromycin 500mg', quantity: 300, notes: 'Prefer long shelf life' },
        ],
      },
    },
  });

  // 00003 — SENT, mixed invitation states (INVITED + VIEWED)
  await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber: n(3),
      title: 'Cold Chain Vaccines — Q3',
      description: 'Urgent quarterly vaccine procurement',
      status: 'SENT',
      deadline: inDays(3),
      requiredDeliveryDate: inDays(10),
      sentAt: ago(1),
      targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
      items: {
        create: [
          { productName: 'Influenza Vaccine', quantity: 200, notes: 'Maintain 2–8°C cold chain' },
          { productName: 'Hepatitis B Vaccine', quantity: 150 },
        ],
      },
      invitations: {
        create: [
          { supplierOrgId: supplierOrg1.id, status: 'VIEWED', invitedAt: ago(1), viewedAt: ago(0.5) },
          { supplierOrgId: supplierOrg2.id, status: 'INVITED', invitedAt: ago(1) },
        ],
      },
    },
  });

  // 00004 — SENT, one supplier DECLINED
  await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber: n(4),
      title: 'Surgical Consumables Restock',
      description: 'Gloves, masks and syringes',
      status: 'SENT',
      deadline: inDays(5),
      requiredDeliveryDate: inDays(15),
      sentAt: ago(2),
      targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
      items: {
        create: [
          { productName: 'Nitrile Gloves (M)', quantity: 5000 },
          { productName: 'Surgical Masks', quantity: 10000 },
        ],
      },
      invitations: {
        create: [
          { supplierOrgId: supplierOrg1.id, status: 'VIEWED', invitedAt: ago(2), viewedAt: ago(1.5) },
          { supplierOrgId: supplierOrg2.id, status: 'DECLINED', invitedAt: ago(2), viewedAt: ago(1.8), declinedAt: ago(1) },
        ],
      },
    },
  });

  // 00005 — IN_REVIEW, supplier activity (SUBMITTED + VIEWED)
  await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber: n(5),
      title: 'Insulin & Diabetic Supplies',
      description: 'Quotes received, under review',
      status: 'IN_REVIEW',
      deadline: ago(1),
      requiredDeliveryDate: inDays(7),
      sentAt: ago(5),
      targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
      items: {
        create: [
          { productName: 'Insulin Glargine', quantity: 400 },
          { productName: 'Glucose Test Strips', quantity: 2000 },
        ],
      },
      invitations: {
        create: [
          { supplierOrgId: supplierOrg1.id, status: 'SUBMITTED', invitedAt: ago(5), viewedAt: ago(4.5), startedAt: ago(4), submittedAt: ago(3) },
          { supplierOrgId: supplierOrg2.id, status: 'VIEWED', invitedAt: ago(5), viewedAt: ago(4) },
        ],
      },
    },
  });

  // 00006 — CLOSED
  await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber: n(6),
      title: 'Bandages & Wound Care (closed)',
      description: 'Completed procurement cycle',
      status: 'CLOSED',
      deadline: ago(20),
      requiredDeliveryDate: ago(10),
      sentAt: ago(30),
      targetSuppliers: [supplierOrg1.id],
      items: {
        create: [{ productName: 'Sterile Gauze 10x10', quantity: 3000 }],
      },
      invitations: {
        create: [
          { supplierOrgId: supplierOrg1.id, status: 'SUBMITTED', invitedAt: ago(30), viewedAt: ago(29), startedAt: ago(28), submittedAt: ago(27) },
        ],
      },
    },
  });

  // 00007 — CANCELLED (abandoned draft)
  await prisma.rfq.create({
    data: {
      ...base,
      rfqNumber: n(7),
      title: 'Seasonal Allergy Stock (cancelled)',
      description: 'No longer needed',
      status: 'CANCELLED',
      requiredDeliveryDate: inDays(30),
      targetSuppliers: [],
      items: {
        create: [{ productName: 'Cetirizine 10mg', quantity: 600 }],
      },
    },
  });

  console.log(
    '   ✅ 7 RFQs: DRAFT(empty), DRAFT(w/ suppliers), 2×SENT (incl. declined), IN_REVIEW, CLOSED, CANCELLED',
  );
}
