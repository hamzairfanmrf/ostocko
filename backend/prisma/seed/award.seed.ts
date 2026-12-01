/**
 * prisma/seed/award.seed.ts
 * Seeds award allocations (Phase 2.2 — quantity-based awards) so the API and
 * the upcoming optimization engine have realized award data, not just quotes.
 *
 *   RFQ-00005 (expired, awarded) — quantity-split + multi-supplier:
 *     Insulin Glargine (req 400) → 150 to supplier1 (v2) + 250 to supplier2 (v1)
 *     Glucose Test Strips (req 2000) → 2000 to supplier1 (v2)
 *   RFQ-00006 (closed) — single full award:
 *     Sterile Gauze (req 3000) → 3000 to supplier1
 *
 * Award unit price is locked from the source quotation line. Awarded source
 * quotations are set to ACCEPTED.
 */
import type { PrismaClient } from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);

export async function seedAwards(prisma: PrismaClient): Promise<void> {
  console.log('🏆 Seeding award allocations (quantity-based)...');

  const year = new Date().getFullYear();
  const n = (seq: number) => `RFQ-${year}-${String(seq).padStart(5, '0')}`;

  const pharmacyOwner = await prisma.user.findUnique({
    where: { email: 'owner@healthcare-pharmacy.com' },
  });
  const [rfq5, rfq6] = await Promise.all([
    prisma.rfq.findFirst({
      where: { rfqNumber: n(5) },
      include: { items: true },
    }),
    prisma.rfq.findFirst({
      where: { rfqNumber: n(6) },
      include: { items: true },
    }),
  ]);

  if (!pharmacyOwner?.organizationId || !rfq5 || !rfq6) {
    throw new Error('award.seed: expected pharmacy owner + RFQs 5,6 to exist');
  }
  const pharmacyOrgId = pharmacyOwner.organizationId;

  // Latest quotation (with items) for a given supplier email on an RFQ.
  const latestQuotation = async (rfqId: string, supplierEmail: string) => {
    const supplier = await prisma.user.findUnique({
      where: { email: supplierEmail },
    });
    if (!supplier?.organizationId) {
      throw new Error(`award.seed: supplier ${supplierEmail} missing org`);
    }
    const q = await prisma.quotation.findFirst({
      where: {
        rfqId,
        organizationId: supplier.organizationId,
        deletedAt: null,
      },
      orderBy: { version: 'desc' },
      include: { items: true },
    });
    if (!q) throw new Error(`award.seed: no quotation for ${supplierEmail}`);
    return q;
  };

  const lineFor = (
    q: { items: { id: string; rfqItemId: string; unitPrice: unknown }[] },
    rfqItemId: string,
  ) => {
    const line = q.items.find((i) => i.rfqItemId === rfqItemId);
    if (!line) throw new Error('award.seed: quotation line not found');
    return line;
  };

  const itemId = (
    rfq: { items: { id: string; productName: string }[] },
    name: string,
  ) => {
    const it = rfq.items.find((i) => i.productName === name);
    if (!it) throw new Error(`award.seed: rfq item ${name} not found`);
    return it.id;
  };

  // ---- RFQ-00005 — quantity-split + multi-supplier --------------------------
  const s1q5 = await latestQuotation(rfq5.id, 'owner@medsupply.com');
  const s2q5 = await latestQuotation(rfq5.id, 'owner@pharmadist.com');
  const insulin = itemId(rfq5, 'Insulin Glargine');
  const strips = itemId(rfq5, 'Glucose Test Strips');

  const s1Insulin = lineFor(s1q5, insulin);
  const s2Insulin = lineFor(s2q5, insulin);
  const s1Strips = lineFor(s1q5, strips);

  const a_s1Insulin = await prisma.awardAllocation.create({
    data: {
      organizationId: pharmacyOrgId,
      rfqId: rfq5.id,
      rfqItemId: insulin,
      quotationId: s1q5.id,
      quotationItemId: s1Insulin.id,
      supplierOrgId: s1q5.organizationId!,
      awardedById: pharmacyOwner.id,
      awardedQuantity: 150,
      awardedUnitPrice: s1Insulin.unitPrice as never,
      awardedAt: ago(0.5),
    },
  });
  const a_s2Insulin = await prisma.awardAllocation.create({
    data: {
      organizationId: pharmacyOrgId,
      rfqId: rfq5.id,
      rfqItemId: insulin,
      quotationId: s2q5.id,
      quotationItemId: s2Insulin.id,
      supplierOrgId: s2q5.organizationId!,
      awardedById: pharmacyOwner.id,
      awardedQuantity: 250,
      awardedUnitPrice: s2Insulin.unitPrice as never,
      awardedAt: ago(0.5),
    },
  });
  const a_s1Strips = await prisma.awardAllocation.create({
    data: {
      organizationId: pharmacyOrgId,
      rfqId: rfq5.id,
      rfqItemId: strips,
      quotationId: s1q5.id,
      quotationItemId: s1Strips.id,
      supplierOrgId: s1q5.organizationId!,
      awardedById: pharmacyOwner.id,
      awardedQuantity: 2000,
      awardedUnitPrice: s1Strips.unitPrice as never,
      awardedAt: ago(0.5),
    },
  });
  // Source quotations approved (have at least one allocation).
  await prisma.quotation.updateMany({
    where: { id: { in: [s1q5.id, s2q5.id] } },
    data: { status: 'APPROVED', approvedAt: ago(0.5) },
  });

  // ---- RFQ-00006 — single full award ---------------------------------------
  const s1q6 = await latestQuotation(rfq6.id, 'owner@medsupply.com');
  const gauze = itemId(rfq6, 'Sterile Gauze 10x10');
  const s1Gauze = lineFor(s1q6, gauze);

  const a_gauze = await prisma.awardAllocation.create({
    data: {
      organizationId: pharmacyOrgId,
      rfqId: rfq6.id,
      rfqItemId: gauze,
      quotationId: s1q6.id,
      quotationItemId: s1Gauze.id,
      supplierOrgId: s1q6.organizationId!,
      awardedById: pharmacyOwner.id,
      awardedQuantity: 3000,
      awardedUnitPrice: s1Gauze.unitPrice as never,
      awardedAt: ago(25),
    },
  });

  // ---- Outcome states (demonstration data for the outcomes API) -------------
  await Promise.all([
    // Gauze fully delivered, on time.
    prisma.awardAllocation.update({
      where: { id: a_gauze.id },
      data: {
        deliveredQuantity: 3000,
        expectedDeliveryDate: ago(15),
        actualDeliveryDate: ago(14),
        deliveredOnTime: true,
        outcomeStatus: 'DELIVERED',
        outcomeRecordedAt: ago(14),
      },
    }),
    // Insulin (supplier1) delivered in full, on time.
    prisma.awardAllocation.update({
      where: { id: a_s1Insulin.id },
      data: {
        deliveredQuantity: 150,
        expectedDeliveryDate: ago(3),
        actualDeliveryDate: ago(3),
        deliveredOnTime: true,
        outcomeStatus: 'DELIVERED',
        outcomeRecordedAt: ago(3),
      },
    }),
    // Insulin (supplier2) partially delivered, late, shortfall of 50.
    prisma.awardAllocation.update({
      where: { id: a_s2Insulin.id },
      data: {
        deliveredQuantity: 200,
        expectedDeliveryDate: ago(2),
        actualDeliveryDate: ago(1),
        deliveredOnTime: false,
        outcomeStatus: 'PARTIALLY_DELIVERED',
        outcomeRecordedAt: ago(1),
      },
    }),
  ]);
  // a_s1Strips intentionally left PENDING_DELIVERY (default, outcome fields null).
  void a_s1Strips;

  console.log(
    '   ✅ 4 award allocations: quantity-split (insulin 150+250), multi-item, single full award',
  );
  console.log(
    '   ✅ outcomes: gauze DELIVERED (on time), insulin split DELIVERED + PARTIALLY_DELIVERED (late), strips PENDING',
  );
}
