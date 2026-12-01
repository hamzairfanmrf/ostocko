/**
 * prisma/seed/urgent.seed.ts
 * Seeds urgent (emergency) orders for the demo "HealthCare Pharmacy"
 * (pharmacyOrg) inviting platform suppliers MedSupply Inc. (supplierOrg1 /
 * owner@medsupply.com) and PharmaDistributors Ltd. (supplierOrg2 /
 * owner@pharmadist.com).
 *
 * RFQ numbers use the distinct `RFQ-YYYY-3NNNN` range so urgent orders are
 * easy to spot next to the standard seeds (RFQ-YYYY-00001..00008).
 *
 * Damage = URGENT rules exercised on every frontend/API branch:
 *
 *   30001 DRAFT (bare)             no suppliers, opens the create sheet
 *   30002 DRAFT (+suppliers)       suppliers saved, not yet sent
 *   30003 SENT live, 0 responses   every supplier can still respond (cap=3)
 *   30004 SENT live, 1 response    mixed invitations (MedSupply SUBMITTED,
 *                                  PharmaDist VIEWED) — partial comparison
 *   30005 SENT live, cap reached   maxQuotations=2, 2 SUBMITTED → respond CTA
 *                                  hidden for suppliers, comparison renders
 *   30006 IN_REVIEW, revisions     MedSupply v1→v2 (revised), PharmaDist v1;
 *                                  tests revision history, canRevise, compare
 *                                  against latest versions only
 *   30007 SENT, revision limit     PharmaDist v1→v2→v3 (canRevise=false at
 *                                  version 3) while the cap (5) is NOT hit
 *   30008 SENT, deadline passed    invitations EXPIRED → suppliers blocked by
 *                                  beyond-deadline / expired invitation states
 *   30009 CLOSED                   terminal urgent order (was active)
 *   30010 CANCELLED                abandoned urgent order
 *   30011 SENT, unlimited          maxQuotations=null → no cap enforcement,
 *                                  2 suppliers responded
 *   30012 SENT, identical quotes    both suppliers quoted exactly the same —
 *                                  tie scenario testing comparison edge case
 *
 * Urgent quotations use FULL availability only (availableQuantity == requested)
 * with unit price + expiry so the comparison sheet has factor winners
 * (price / expiry / discount / freeQty) and a recommended supplier.
 */
import type {
  PrismaClient,
  Organization,
  User,
} from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const inMonths = (months: number) =>
  new Date(Date.now() + months * 30.44 * DAY);

interface SeedUrgentInput {
  pharmacyOrg: Organization;
  pharmacyOwner: User;
  supplierOrg1: Organization;
  supplierOwner1: User;
  supplierOrg2: Organization;
  supplierOwner2: User;
}

type SupplierKey = keyof Pick<SeedUrgentInput, 'supplierOrg1' | 'supplierOrg2'>;

interface OfferItem {
  productName: string;
  unitPrice: string;
  expiryMonths?: number;
  /** Exact expiry timestamp — when shared across suppliers makes the tie real
   * (identical quotes stay literally identical instead of differing by the
   * few ms Date.now() would produce per createOffer call). */
  expiryDate?: Date;
  discountPercent?: string;
  promoQuantity?: number;
  freeQuantity?: number;
  notes?: string;
}

interface Offer {
  supplier: SupplierKey;
  version: number;
  isLatest: boolean;
  submittedAt?: Date;
  items: OfferItem[];
}

export async function seedUrgentOrders(
  prisma: PrismaClient,
  input: SeedUrgentInput,
): Promise<void> {
  const { pharmacyOrg, pharmacyOwner, supplierOrg1, supplierOrg2 } = input;
  console.log('⚡ Seeding urgent orders (all cases)...');

  const supplier = {
    supplierOrg1: { org: supplierOrg1, owner: input.supplierOwner1 },
    supplierOrg2: { org: supplierOrg2, owner: input.supplierOwner2 },
  };

  const year = new Date().getFullYear();
  const n = (seq: number) => `RFQ-${year}-3${String(seq).padStart(4, '0')}`;
  const base = {
    organizationId: pharmacyOrg.id,
    createdById: pharmacyOwner.id,
    type: 'URGENT' as const,
  };

  const itemOf = (
    rfq: { items: { id: string; productName: string; quantity: number }[] },
    productName: string,
  ) => {
    const item = rfq.items.find((i) => i.productName === productName);
    if (!item) throw new Error(`urgent.seed: item "${productName}" not found`);
    return item;
  };

  const markInvitation = (
    rfqId: string,
    key: SupplierKey,
    status: 'INVITED' | 'VIEWED' | 'SUBMITTED' | 'DECLINED' | 'EXPIRED',
    timestamps: {
      viewedAt?: Date;
      startedAt?: Date;
      submittedAt?: Date;
      declinedAt?: Date;
      expiredAt?: Date;
    } = {},
  ) =>
    prisma.supplierInvitation.upsert({
      where: {
        rfqId_supplierOrgId: { rfqId, supplierOrgId: supplier[key].org.id },
      },
      create: {
        rfqId,
        supplierOrgId: supplier[key].org.id,
        status,
        invitedAt: ago(1),
        ...timestamps,
      },
      update: {
        status,
        ...timestamps,
      },
    });

  const createOffer = async (
    rfq: {
      id: string;
      items: { id: string; productName: string; quantity: number }[];
    },
    { supplier: key, version, isLatest, submittedAt, items }: Offer,
  ) => {
    const org = supplier[key].org;
    const owner = supplier[key].owner;
    await prisma.quotation.create({
      data: {
        rfqId: rfq.id,
        organizationId: org.id,
        createdById: owner.id,
        version,
        status: 'SUBMITTED',
        isLatestVersion: isLatest,
        submittedAt: submittedAt ?? ago(0.5),
        notes: 'Urgent response — full availability.',
        items: {
          create: items.map((i) => {
            const rfqItem = itemOf(rfq, i.productName);
            return {
              rfqItemId: rfqItem.id,
              unitPrice: i.unitPrice,
              currency: 'CAD',
              expiryDate: i.expiryDate ?? inMonths(i.expiryMonths ?? 12),
              availableQuantity: rfqItem.quantity,
              ...(i.discountPercent !== undefined && {
                discountPercent: i.discountPercent,
              }),
              ...(i.promoQuantity !== undefined && {
                promoQuantity: i.promoQuantity,
              }),
              ...(i.freeQuantity !== undefined && {
                freeQuantity: i.freeQuantity,
              }),
              ...(i.notes && { notes: i.notes }),
            };
          }),
        },
      },
    });
    await markInvitation(rfq.id, key, 'SUBMITTED', {
      startedAt: ago(0.7),
      submittedAt: submittedAt ?? ago(0.5),
      ...(key === 'supplierOrg2'
        ? { viewedAt: ago(0.8) }
        : { viewedAt: ago(0.6) }),
    });
  };

  const createUrgentRfq = async (
    seq: number,
    data: {
      title: string;
      description: string;
      status: 'DRAFT' | 'SENT' | 'IN_REVIEW' | 'CLOSED' | 'CANCELLED';
      items: { productName: string; quantity: number; notes?: string }[];
      targetSuppliers?: string[];
      maxQuotations?: number | null;
      sentAt?: Date;
      deadline?: Date;
    },
  ) => {
    const rfq = await prisma.rfq.create({
      data: {
        ...base,
        rfqNumber: n(seq),
        title: data.title,
        description: data.description,
        status: data.status,
        maxQuotations: data.maxQuotations,
        targetSuppliers: data.targetSuppliers ?? [],
        sentAt: data.sentAt ?? null,
        deadline: data.deadline ?? null,
        items: { create: data.items },
      },
      include: { items: true },
    });
    return rfq;
  };

  // -------------------------------------------------------------------------
  // 30001 — DRAFT (bare): opens the create sheet when the row is clicked.
  // -------------------------------------------------------------------------
  await createUrgentRfq(1, {
    title: 'Urgent ICU Oxygen Masks',
    description: 'Emergency draft — adult oxygen masks for the ICU wing.',
    status: 'DRAFT',
    items: [
      { productName: 'Adult Oxygen Mask, non-rebreather', quantity: 500 },
    ],
  });

  // -------------------------------------------------------------------------
  // 30002 — DRAFT with suppliers saved (not yet sent).
  // -------------------------------------------------------------------------
  await createUrgentRfq(2, {
    title: 'Insulin Pen Emergency Stock',
    description: 'Draft ready — suppliers chosen, sending on approval.',
    status: 'DRAFT',
    maxQuotations: 3,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    items: [
      { productName: 'Insulin Lispro Pen 3ml', quantity: 300 },
      { productName: 'Blood Glucose Test Strips', quantity: 1500 },
    ],
  });

  // -------------------------------------------------------------------------
  // 30003 — SENT, live, no responses yet. Suppliers can still respond.
  // -------------------------------------------------------------------------
  const rfq30003 = await createUrgentRfq(3, {
    title: 'IV Normal Saline 0.9% 1L',
    description: 'Emergency hydration stock for the emergency department.',
    status: 'SENT',
    maxQuotations: 3,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(0.25),
    items: [
      { productName: 'Sodium Chloride 0.9% IV Solution 1L', quantity: 600 },
    ],
  });
  await markInvitation(rfq30003.id, 'supplierOrg1', 'INVITED');
  await markInvitation(rfq30003.id, 'supplierOrg2', 'VIEWED');

  // -------------------------------------------------------------------------
  // 30004 — SENT, live, MedSupply submitted; PharmaDistributors only viewed.
  // -------------------------------------------------------------------------
  const rfq30004 = await createUrgentRfq(4, {
    title: 'Emergency Antibiotic Stock — ICU',
    description: 'Critical antibiotic restock for in-patient care.',
    status: 'SENT',
    maxQuotations: 3,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(0.5),
    items: [
      { productName: 'Amoxicillin-Clavulanate 875/125mg', quantity: 400 },
      { productName: 'Ceftriaxone 1g IV', quantity: 500 },
    ],
  });
  await createOffer(rfq30004, {
    supplier: 'supplierOrg1',
    version: 1,
    isLatest: true,
    items: [
      {
        productName: 'Amoxicillin-Clavulanate 875/125mg',
        unitPrice: '1.20',
        expiryMonths: 14,
        discountPercent: '2.00',
        notes: 'Blister pack, lot V-8841.',
      },
      { productName: 'Ceftriaxone 1g IV', unitPrice: '3.45', expiryMonths: 10 },
    ],
  });
  await markInvitation(rfq30004.id, 'supplierOrg2', 'VIEWED', {
    viewedAt: ago(0.3),
  });

  // -------------------------------------------------------------------------
  // 30005 — SENT, live, CAP REACHED (2/2): respond CTA hidden for suppliers.
  // Prices/expiry picked so each supplier wins a comparison factor.
  // -------------------------------------------------------------------------
  const rfq30005 = await createUrgentRfq(5, {
    title: 'Adrenaline 1mg/ml Ampoules',
    description: 'Emergency adrenaline for cardiac care — immediate need.',
    status: 'SENT',
    maxQuotations: 2,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(0.75),
    items: [
      { productName: 'Adrenaline (Epinephrine) 1mg/ml Ampoule', quantity: 200 },
    ],
  });
  await createOffer(rfq30005, {
    supplier: 'supplierOrg1',
    version: 1,
    isLatest: true,
    items: [
      {
        productName: 'Adrenaline (Epinephrine) 1mg/ml Ampoule',
        unitPrice: '1.45',
        expiryMonths: 9,
        discountPercent: '2.00',
      },
    ],
  });
  await createOffer(rfq30005, {
    supplier: 'supplierOrg2',
    version: 1,
    isLatest: true,
    items: [
      {
        productName: 'Adrenaline (Epinephrine) 1mg/ml Ampoule',
        unitPrice: '1.60',
        expiryMonths: 17,
        discountPercent: '5.00',
        freeQuantity: 5,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 30006 — IN_REVIEW with a revision round: MedSupply v1 → v2 (revised),
  // PharmaDistributors v1. Compare must use the latest versions only.
  // -------------------------------------------------------------------------
  const rfq30006 = await createUrgentRfq(6, {
    title: 'Insulin Glargine & Glucose Strips',
    description: 'Diabetes ward restock — quotes under review.',
    status: 'IN_REVIEW',
    maxQuotations: 4,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(3),
    deadline: ago(0.5),
    items: [
      { productName: 'Insulin Glargine 100u/ml Pen', quantity: 400 },
      { productName: 'Blood Glucose Test Strips', quantity: 2000 },
    ],
  });
  await createOffer(rfq30006, {
    supplier: 'supplierOrg1',
    version: 1,
    isLatest: false,
    submittedAt: ago(2),
    items: [
      {
        productName: 'Insulin Glargine 100u/ml Pen',
        unitPrice: '61.00',
        expiryMonths: 15,
        discountPercent: '3.00',
      },
      {
        productName: 'Blood Glucose Test Strips',
        unitPrice: '0.42',
        expiryMonths: 12,
      },
    ],
  });
  await createOffer(rfq30006, {
    supplier: 'supplierOrg1',
    version: 2,
    isLatest: true,
    submittedAt: ago(0.8),
    items: [
      {
        productName: 'Insulin Glargine 100u/ml Pen',
        unitPrice: '58.90',
        expiryMonths: 16,
        discountPercent: '6.00',
        freeQuantity: 5,
        notes: 'Revised — volume discount + 5 free pens.',
      },
      {
        productName: 'Blood Glucose Test Strips',
        unitPrice: '0.38',
        expiryMonths: 12,
        discountPercent: '4.00',
      },
    ],
  });
  await createOffer(rfq30006, {
    supplier: 'supplierOrg2',
    version: 1,
    isLatest: true,
    submittedAt: ago(1.5),
    items: [
      {
        productName: 'Insulin Glargine 100u/ml Pen',
        unitPrice: '60.20',
        expiryMonths: 22,
        discountPercent: '5.00',
        freeQuantity: 2,
      },
      {
        productName: 'Blood Glucose Test Strips',
        unitPrice: '0.44',
        expiryMonths: 18,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 30007 — SENT, revision limit exhausted (v3) while the cap (5) is NOT hit.
  // -------------------------------------------------------------------------
  const rfq30007 = await createUrgentRfq(7, {
    title: 'Surgical Sutures & Sterile Gauze',
    description: 'Theatre consumables — urgent restock.',
    status: 'SENT',
    maxQuotations: 5,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(1.5),
    items: [
      { productName: 'Surgical Suture 3-0 (12 packs)', quantity: 800 },
      { productName: 'Sterile Gauze Swabs 10x10cm', quantity: 4000 },
    ],
  });
  await createOffer(rfq30007, {
    supplier: 'supplierOrg2',
    version: 1,
    isLatest: false,
    submittedAt: ago(1.4),
    items: [
      {
        productName: 'Surgical Suture 3-0 (12 packs)',
        unitPrice: '4.10',
        expiryMonths: 13,
      },
      {
        productName: 'Sterile Gauze Swabs 10x10cm',
        unitPrice: '0.22',
        expiryMonths: 11,
      },
    ],
  });
  await createOffer(rfq30007, {
    supplier: 'supplierOrg2',
    version: 2,
    isLatest: false,
    submittedAt: ago(1.1),
    items: [
      {
        productName: 'Surgical Suture 3-0 (12 packs)',
        unitPrice: '3.95',
        expiryMonths: 11,
        discountPercent: '3.00',
      },
      {
        productName: 'Sterile Gauze Swabs 10x10cm',
        unitPrice: '0.20',
        expiryMonths: 10,
        discountPercent: '2.00',
      },
    ],
  });
  await createOffer(rfq30007, {
    supplier: 'supplierOrg2',
    version: 3,
    isLatest: true,
    submittedAt: ago(0.6),
    items: [
      {
        productName: 'Surgical Suture 3-0 (12 packs)',
        unitPrice: '3.80',
        expiryMonths: 12,
        discountPercent: '5.00',
        promoQuantity: 10,
      },
      {
        productName: 'Sterile Gauze Swabs 10x10cm',
        unitPrice: '0.18',
        expiryMonths: 11,
        discountPercent: '4.00',
        freeQuantity: 100,
        notes: 'Best price — final revision.',
      },
    ],
  });
  await createOffer(rfq30007, {
    supplier: 'supplierOrg1',
    version: 1,
    isLatest: true,
    submittedAt: ago(0.7),
    items: [
      {
        productName: 'Surgical Suture 3-0 (12 packs)',
        unitPrice: '4.00',
        expiryMonths: 14,
        discountPercent: '2.00',
      },
      {
        productName: 'Sterile Gauze Swabs 10x10cm',
        unitPrice: '0.21',
        expiryMonths: 13,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 30008 — SENT but deadline passed → invitations EXPIRED, no responses.
  // -------------------------------------------------------------------------
  const rfq30008 = await createUrgentRfq(8, {
    title: 'Post-Surgical Pain Management',
    description: 'Pain control stock request — deadline has passed.',
    status: 'SENT',
    maxQuotations: 2,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(2.5),
    deadline: ago(1),
    items: [
      { productName: 'Tramadol 50mg Capsules', quantity: 800 },
      { productName: 'Paracetamol IV 1g/100ml', quantity: 300 },
    ],
  });
  await markInvitation(rfq30008.id, 'supplierOrg1', 'EXPIRED', {
    viewedAt: ago(2),
    expiredAt: ago(1),
  });
  await markInvitation(rfq30008.id, 'supplierOrg2', 'EXPIRED', {
    viewedAt: ago(1.8),
    expiredAt: ago(1),
  });

  // -------------------------------------------------------------------------
  // 30009 — CLOSED terminal urgent order (was active, supplier approved).
  // -------------------------------------------------------------------------
  const rfq30009 = await createUrgentRfq(9, {
    title: 'PPE Emergency Restock (closed)',
    description: 'Completed urgent PPE order.',
    status: 'CLOSED',
    maxQuotations: 2,
    targetSuppliers: [supplierOrg1.id],
    sentAt: ago(6),
    deadline: ago(4),
    items: [
      { productName: 'N95 Respirator Masks', quantity: 2000 },
      { productName: 'Nitrile Examination Gloves (M)', quantity: 3000 },
    ],
  });
  const q30009 = await prisma.quotation.create({
    data: {
      rfqId: rfq30009.id,
      organizationId: supplierOrg1.id,
      createdById: input.supplierOwner1.id,
      version: 1,
      status: 'APPROVED',
      isLatestVersion: true,
      submittedAt: ago(4.5),
      approvedAt: ago(3),
      notes: 'Full delivery accepted for the closed urgent order.',
      items: {
        create: [
          {
            rfqItemId: itemOf(rfq30009, 'N95 Respirator Masks').id,
            unitPrice: '1.10',
            currency: 'CAD',
            availableQuantity: 2000,
            expiryDate: inMonths(14),
          },
          {
            rfqItemId: itemOf(rfq30009, 'Nitrile Examination Gloves (M)').id,
            unitPrice: '0.06',
            currency: 'CAD',
            availableQuantity: 3000,
            expiryDate: inMonths(18),
          },
        ],
      },
    },
  });
  await prisma.supplierInvitation.upsert({
    where: {
      rfqId_supplierOrgId: {
        rfqId: rfq30009.id,
        supplierOrgId: supplierOrg1.id,
      },
    },
    create: {
      rfqId: rfq30009.id,
      supplierOrgId: supplierOrg1.id,
      status: 'SUBMITTED',
      invitedAt: ago(6),
      viewedAt: ago(5.8),
      startedAt: ago(5.5),
      submittedAt: ago(4.5),
    },
    update: { status: 'SUBMITTED', submittedAt: ago(4.5) },
  });
  void q30009;

  // -------------------------------------------------------------------------
  // 30010 — CANCELLED abandoned urgent order.
  // -------------------------------------------------------------------------
  await createUrgentRfq(10, {
    title: 'Emergency Diabetic Test Strips (cancelled)',
    description: 'No longer needed — cancelled.',
    status: 'CANCELLED',
    items: [{ productName: 'Blood Glucose Test Strips', quantity: 800 }],
  });

  // -------------------------------------------------------------------------
  // 30011 — SENT, maxQuotations=null (unlimited) with 2 responses.
  // -------------------------------------------------------------------------
  const rfq30011 = await createUrgentRfq(11, {
    title: 'Critical Care Oxygen & Airway',
    description: 'Oxygen therapy and airway management — unlimited responses.',
    status: 'SENT',
    maxQuotations: null,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(0.4),
    items: [
      { productName: 'Adult Oxygen Mask, non-rebreather', quantity: 400 },
      { productName: 'Endotracheal Tube 7.5mm', quantity: 250 },
    ],
  });
  await createOffer(rfq30011, {
    supplier: 'supplierOrg1',
    version: 1,
    isLatest: true,
    items: [
      {
        productName: 'Adult Oxygen Mask, non-rebreather',
        unitPrice: '2.40',
        expiryMonths: 24,
      },
      {
        productName: 'Endotracheal Tube 7.5mm',
        unitPrice: '3.60',
        expiryMonths: 30,
      },
    ],
  });
  await createOffer(rfq30011, {
    supplier: 'supplierOrg2',
    version: 1,
    isLatest: true,
    items: [
      {
        productName: 'Adult Oxygen Mask, non-rebreather',
        unitPrice: '2.30',
        expiryMonths: 28,
        discountPercent: '3.00',
      },
      {
        productName: 'Endotracheal Tube 7.5mm',
        unitPrice: '3.75',
        expiryMonths: 26,
        discountPercent: '2.00',
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 30012 — SENT, both suppliers quoted exactly the same (tie scenario).
  // -------------------------------------------------------------------------
  const rfq30012 = await createUrgentRfq(12, {
    title: 'Paracetamol IV Identical Quotes',
    description: 'Test tie — both suppliers submitted identical quotes.',
    status: 'SENT',
    maxQuotations: 2,
    targetSuppliers: [supplierOrg1.id, supplierOrg2.id],
    sentAt: ago(0.3),
    items: [
      { productName: 'Paracetamol IV 1g/100ml', quantity: 500 },
      { productName: 'Ibuprofen 400mg Tablets', quantity: 1200 },
    ],
  });
  // Shared exact expiry timestamps so the tie is real — both suppliers quote
  // the very same expiry date, not one a few ms apart.
  const paracetamolVExpiry = inMonths(18);
  const ibuprofenExpiry = inMonths(24);
  await createOffer(rfq30012, {
    supplier: 'supplierOrg1',
    version: 1,
    isLatest: true,
    items: [
      {
        productName: 'Paracetamol IV 1g/100ml',
        unitPrice: '2.75',
        expiryDate: paracetamolVExpiry,
        discountPercent: '4.00',
      },
      {
        productName: 'Ibuprofen 400mg Tablets',
        unitPrice: '0.35',
        expiryDate: ibuprofenExpiry,
        discountPercent: '3.00',
        freeQuantity: 50,
      },
    ],
  });
  await createOffer(rfq30012, {
    supplier: 'supplierOrg2',
    version: 1,
    isLatest: true,
    items: [
      {
        productName: 'Paracetamol IV 1g/100ml',
        unitPrice: '2.75',
        expiryDate: paracetamolVExpiry,
        discountPercent: '4.00',
      },
      {
        productName: 'Ibuprofen 400mg Tablets',
        unitPrice: '0.35',
        expiryDate: ibuprofenExpiry,
        discountPercent: '3.00',
        freeQuantity: 50,
      },
    ],
  });

  console.log(
    '   ✅ 12 urgent orders: DRAFT×2, SENT live (0/1 response, cap hit, expired, unlimited, identical quotes), IN_REVIEW (revisions), revision-limit, CLOSED, CANCELLED',
  );
}
