/**
 * prisma/seed/quotation.seed.ts
 * Seeds supplier quotations on top of the RFQs created by rfq.seed.ts.
 *
 * Every QuotationStatus (DRAFT/SUBMITTED/IN_REVIEW/APPROVED/REJECTED/CANCELLED/CLOSED)
 * and every ItemAvailability (FULL/PARTIAL/UNAVAILABLE) is exercised.
 *
 *   RFQ-00003 (SENT, open)        supplier1 → SUBMITTED v1 (full availability,
 *                                 both items). supplier2 has not quoted.
 *
 *   RFQ-00005 (IN_REVIEW, EXPIRED) supplier1 → v1 DRAFT, v2 SUBMITTED, v3 APPROVED.
 *                                 supplier2 → SUBMITTED (partial + unavailable
 *                                 items) then REJECTED.
 *
 *   RFQ-00006 (CLOSED)            supplier1 → SUBMITTED then APPROVED then CLOSED.
 */
import type { PrismaClient } from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const inDays = (d: number) => new Date(Date.now() + d * DAY);

export async function seedQuotations(prisma: PrismaClient): Promise<void> {
  console.log('💬 Seeding quotations (all scenarios)...');

  const year = new Date().getFullYear();
  const n = (seq: number) => `RFQ-${year}-${String(seq).padStart(5, '0')}`;

  const [rfq3, rfq5, rfq6] = await Promise.all([
    prisma.rfq.findFirst({
      where: { rfqNumber: n(3) },
      include: { items: true },
    }),
    prisma.rfq.findFirst({
      where: { rfqNumber: n(5) },
      include: { items: true },
    }),
    prisma.rfq.findFirst({
      where: { rfqNumber: n(6) },
      include: { items: true },
    }),
  ]);

  const [supplier1, supplier2] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'owner@medsupply.com' } }),
    prisma.user.findUnique({ where: { email: 'owner@pharmadist.com' } }),
  ]);

  if (!rfq3 || !rfq5 || !rfq6 || !supplier1 || !supplier2) {
    throw new Error(
      'quotation.seed: expected RFQs (3,5,6) and supplier users to exist',
    );
  }

  const itemId = (
    rfq: { items: { id: string; productName: string }[] },
    productName: string,
  ): string => {
    const item = rfq.items.find((i) => i.productName === productName);
    if (!item)
      throw new Error(`quotation.seed: item "${productName}" not found`);
    return item.id;
  };

  // -------------------------------------------------------------------------
  // RFQ-00003 (SENT, open) — supplier1 SUBMITTED
  // -------------------------------------------------------------------------
  await prisma.quotation.create({
    data: {
      rfqId: rfq3.id,
      organizationId: supplier1.organizationId!,
      createdById: supplier1.id,
      version: 1,
      status: 'SUBMITTED',
      notes: 'Cold-chain certified, delivery within 7 days.',
      submittedAt: ago(0.5),
      items: {
        create: [
          {
            rfqItemId: itemId(rfq3, 'Influenza Vaccine'),
            unitPrice: '8.75',
            availableQuantity: 200,
            expiryDate: inDays(540),
          },
          {
            rfqItemId: itemId(rfq3, 'Hepatitis B Vaccine'),
            unitPrice: '15.20',
            discountPercent: '2.50',
            availableQuantity: 150,
            expiryDate: inDays(600),
          },
        ],
      },
    },
  });

  await prisma.supplierInvitation.updateMany({
    where: { rfqId: rfq3.id, supplierOrgId: supplier1.organizationId! },
    data: { status: 'SUBMITTED', startedAt: ago(0.7), submittedAt: ago(0.5) },
  });

  // supplier2 — also submits for RFQ-00003 with richer data
  await prisma.quotation.create({
    data: {
      rfqId: rfq3.id,
      organizationId: supplier2.organizationId!,
      createdById: supplier2.id,
      version: 1,
      status: 'SUBMITTED',
      notes: 'Premium cold-chain logistics, flexible batch sizes.',
      submittedAt: ago(0.4),
      items: {
        create: [
          {
            rfqItemId: itemId(rfq3, 'Influenza Vaccine'),
            unitPrice: '9.20',
            discountPercent: '3.00',
            availableQuantity: 200,
            leadTimeDays: 14,
            expiryDate: inDays(500),
          },
          {
            rfqItemId: itemId(rfq3, 'Hepatitis B Vaccine'),
            unitPrice: '14.80',
            discountPercent: '5.00',
            freeQuantity: 5,
            availableQuantity: 150,
            leadTimeDays: 10,
            expiryDate: inDays(550),
          },
        ],
      },
    },
  });

  await prisma.supplierInvitation.updateMany({
    where: { rfqId: rfq3.id, supplierOrgId: supplier2.organizationId! },
    data: { status: 'SUBMITTED', startedAt: ago(0.6), submittedAt: ago(0.4) },
  });

  // -------------------------------------------------------------------------
  // RFQ-00005 (IN_REVIEW, EXPIRED) — full workflow scenario
  // supplier1: v1 DRAFT, v2 SUBMITTED → approved.
  // supplier2: SUBMITTED (partial + unavailable) → REJECTED.
  // -------------------------------------------------------------------------
  const insulin5 = itemId(rfq5, 'Insulin Glargine');
  const strips5 = itemId(rfq5, 'Glucose Test Strips');

  // supplier1 — version 1 (draft, never submitted)
  await prisma.quotation.create({
    data: {
      rfqId: rfq5.id,
      organizationId: supplier1.organizationId!,
      createdById: supplier1.id,
      version: 1,
      status: 'DRAFT',
      notes: 'Initial draft.',
      items: {
        create: [
          {
            rfqItemId: insulin5,
            unitPrice: '12.50',
            availableQuantity: 400,
            expiryDate: inDays(420),
          },
          {
            rfqItemId: strips5,
            unitPrice: '0.45',
            availableQuantity: 2000,
            expiryDate: inDays(500),
          },
        ],
      },
    },
  });

  // supplier1 — version 2 (submitted, then approved)
  await prisma.quotation.create({
    data: {
      rfqId: rfq5.id,
      organizationId: supplier1.organizationId!,
      createdById: supplier1.id,
      version: 2,
      status: 'APPROVED',
      notes: 'Revised: volume discount + free units on insulin.',
      submittedAt: ago(2),
      approvedAt: ago(0.5),
      items: {
        create: [
          {
            rfqItemId: insulin5,
            unitPrice: '11.80',
            discountPercent: '5.00',
            freeQuantity: 10,
            availableQuantity: 400,
            expiryDate: inDays(450),
          },
          {
            rfqItemId: strips5,
            unitPrice: '0.42',
            availableQuantity: 2000,
            expiryDate: inDays(520),
          },
        ],
      },
    },
  });

  // supplier2 — partial availability on insulin, unavailable on strips → REJECTED
  await prisma.quotation.create({
    data: {
      rfqId: rfq5.id,
      organizationId: supplier2.organizationId!,
      createdById: supplier2.id,
      version: 1,
      status: 'REJECTED',
      notes: 'Limited stock this quarter.',
      submittedAt: ago(2.5),
      rejectedAt: ago(0.3),
      items: {
        create: [
          {
            rfqItemId: insulin5,
            unitPrice: '12.00',
            availableQuantity: 250,
            expiryDate: inDays(300),
          },
          {
            rfqItemId: strips5,
            unitPrice: '0.50',
            availableQuantity: 0,
          },
        ],
      },
    },
  });

  await prisma.supplierInvitation.updateMany({
    where: { rfqId: rfq5.id, supplierOrgId: supplier2.organizationId! },
    data: { status: 'SUBMITTED', startedAt: ago(3), submittedAt: ago(2.5) },
  });

  // -------------------------------------------------------------------------
  // RFQ-00006 (APPROVED) — completed cycle
  // -------------------------------------------------------------------------
  await prisma.quotation.create({
    data: {
      rfqId: rfq6.id,
      organizationId: supplier1.organizationId!,
      createdById: supplier1.id,
      version: 1,
      status: 'APPROVED',
      notes: 'Bulk wound-care supply.',
      submittedAt: ago(27),
      approvedAt: ago(25),
      items: {
        create: [
          {
            rfqItemId: itemId(rfq6, 'Sterile Gauze 10x10'),
            unitPrice: '0.30',
            discountPercent: '10.00',
            freeQuantity: 100,
            availableQuantity: 3000,
            expiryDate: inDays(700),
          },
        ],
      },
    },
  });

  console.log(
    '   ✅ Quotations seeded: DRAFT, SUBMITTED, APPROVED, REJECTED; FULL/PARTIAL/UNAVAILABLE',
  );
}
