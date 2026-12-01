/**
 * prisma/seed/activity.seed.ts
 * Seeds realistic activity feed records for the demo data so the dashboard
 * "Recent Activity" panels and the /activities feed have content on first load.
 * Mirrors the seeded RFQ / quotation / award / catalog events.
 */
import type {
  Prisma,
  PrismaClient,
  User,
  Organization,
  ActivityAction,
  ActivityCategory,
} from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);

interface SeedActivityInput {
  pharmacyOrg: Organization;
  pharmacyOwner: User;
  pharmacyStaff: User;
  supplierOrg1: Organization;
  supplierOwner1: User;
  supplierOrg2: Organization;
  supplierOwner2: User;
}

interface ActivityRow {
  category: ActivityCategory;
  action: ActivityAction;
  title: string;
  message: string;
  organizationId: string;
  actorId?: string;
  actorName: string;
  entityType?: string;
  entityId?: string;
  createdAt: Date;
  data?: Prisma.InputJsonValue;
}

export async function seedActivities(
  prisma: PrismaClient,
  input: SeedActivityInput,
): Promise<void> {
  console.log('📰 Seeding activities...');

  const {
    pharmacyOrg,
    pharmacyOwner,
    pharmacyStaff,
    supplierOrg1,
    supplierOwner1,
    supplierOrg2,
    supplierOwner2,
  } = input;

  const rfqs = await prisma.rfq.findMany();
  const rfqMap = new Map(rfqs.map((r) => [r.rfqNumber, r]));

  const entity = (num: string) => {
    const rfq = rfqMap.get(num);
    return { entityType: 'rfq', entityId: rfq?.id ?? 'unknown' };
  };

  const pharmacyOwnerName = `${pharmacyOwner.firstName} ${pharmacyOwner.lastName}`;
  const pharmacyStaffName = `${pharmacyStaff.firstName} ${pharmacyStaff.lastName}`;
  const supplier1Name = `${supplierOwner1.firstName} ${supplierOwner1.lastName}`;
  const supplier2Name = `${supplierOwner2.firstName} ${supplierOwner2.lastName}`;

  const rows: ActivityRow[] = [
    // -----------------------------------------------------------------------
    // Pharmacy — RFQ lifecycle
    // -----------------------------------------------------------------------
    {
      category: 'RFQ',
      action: 'CREATED',
      title: 'RFQ created',
      message: 'Cold Chain Vaccines — Q3 (RFQ-2026-00003) was created.',
      organizationId: pharmacyOrg.id,
      actorId: pharmacyOwner.id,
      actorName: pharmacyOwnerName,
      createdAt: ago(9),
      ...entity('RFQ-2026-00003'),
      data: { rfqNumber: 'RFQ-2026-00003' },
    },
    {
      category: 'RFQ',
      action: 'SENT',
      title: 'RFQ sent to suppliers',
      message: 'Cold Chain Vaccines — Q3 (RFQ-2026-00003) sent to 2 suppliers.',
      organizationId: pharmacyOrg.id,
      actorId: pharmacyOwner.id,
      actorName: pharmacyOwnerName,
      createdAt: ago(8),
      ...entity('RFQ-2026-00003'),
      data: { rfqNumber: 'RFQ-2026-00003', suppliers: 2 },
    },
    {
      category: 'RFQ',
      action: 'SENT',
      title: 'RFQ sent to suppliers',
      message:
        'Insulin & Diabetic Supplies (RFQ-2026-00005) sent to 2 suppliers.',
      organizationId: pharmacyOrg.id,
      actorId: pharmacyOwner.id,
      actorName: pharmacyOwnerName,
      createdAt: ago(5),
      ...entity('RFQ-2026-00005'),
      data: { rfqNumber: 'RFQ-2026-00005', suppliers: 2 },
    },
    {
      category: 'QUOTATION',
      action: 'RECEIVED',
      title: 'New quotation received',
      message:
        'MedSupply Inc. submitted a quotation for Cold Chain Vaccines — Q3 (RFQ-2026-00003).',
      organizationId: pharmacyOrg.id,
      actorId: pharmacyStaff.id,
      actorName: pharmacyStaffName,
      createdAt: ago(0.5),
      ...entity('RFQ-2026-00003'),
      data: {
        rfqNumber: 'RFQ-2026-00003',
        actorOrgName: supplierOrg1.name,
      },
    },
    {
      category: 'SUPPLIER',
      action: 'DECLINED',
      title: 'Supplier declined an RFQ',
      message:
        'PharmaDistributors Ltd. declined Surgical Consumables Restock (RFQ-2026-00004).',
      organizationId: pharmacyOrg.id,
      actorName: supplierOrg2.name,
      createdAt: ago(1),
      ...entity('RFQ-2026-00004'),
      data: { rfqNumber: 'RFQ-2026-00004', actorOrgName: supplierOrg2.name },
    },
    {
      category: 'PROCUREMENT',
      action: 'AWARDED',
      title: 'Award allocation placed',
      message:
        'Insulin & Diabetic Supplies (RFQ-2026-00005) awarded to MedSupply Inc.',
      organizationId: pharmacyOrg.id,
      actorId: pharmacyOwner.id,
      actorName: pharmacyOwnerName,
      createdAt: ago(0.3),
      ...entity('RFQ-2026-00005'),
      data: { rfqNumber: 'RFQ-2026-00005', actorOrgName: supplierOrg1.name },
    },
    {
      category: 'CATALOG',
      action: 'PROCESSED',
      title: 'Catalog processed — review required',
      message:
        'Catalog "Quality Rx Essentials" processed with 3 product(s). Review and confirm.',
      organizationId: pharmacyOrg.id,
      actorName: 'OCR',
      createdAt: ago(1),
      entityType: 'catalog',
      entityId: 'catalog-quality-rx',
      data: { catalogTitle: 'Quality Rx Essentials', itemCount: 3 },
    },
    {
      category: 'ORGANIZATION',
      action: 'VERIFIED',
      title: 'Organization verified',
      message: 'Your pharmacy organization has been verified on the platform.',
      organizationId: pharmacyOrg.id,
      actorName: 'System',
      createdAt: ago(30),
    },

    // -----------------------------------------------------------------------
    // Supplier 1 (MedSupply Inc.)
    // -----------------------------------------------------------------------
    {
      category: 'RFQ',
      action: 'INVITED',
      title: 'New request for quotation',
      message:
        'HealthCare Pharmacy invited you to quote on Cold Chain Vaccines — Q3 (RFQ-2026-00003).',
      organizationId: supplierOrg1.id,
      actorId: supplierOwner1.id,
      actorName: supplier1Name,
      createdAt: ago(8),
      ...entity('RFQ-2026-00003'),
      data: { rfqNumber: 'RFQ-2026-00003', actorOrgName: pharmacyOrg.name },
    },
    {
      category: 'QUOTATION',
      action: 'SUBMITTED',
      title: 'Quotation submitted',
      message:
        'Submitted your quotation for Insulin & Diabetic Supplies (RFQ-2026-00005).',
      organizationId: supplierOrg1.id,
      actorId: supplierOwner1.id,
      actorName: supplier1Name,
      createdAt: ago(2),
      ...entity('RFQ-2026-00005'),
      data: { rfqNumber: 'RFQ-2026-00005', actorOrgName: pharmacyOrg.name },
    },
    {
      category: 'PROCUREMENT',
      action: 'AWARDED',
      title: "You've been awarded",
      message:
        'HealthCare Pharmacy awarded you the Insulin & Diabetic Supplies (RFQ-2026-00005).',
      organizationId: supplierOrg1.id,
      actorId: supplierOwner1.id,
      actorName: supplier1Name,
      createdAt: ago(0.3),
      ...entity('RFQ-2026-00005'),
      data: { rfqNumber: 'RFQ-2026-00005', actorOrgName: pharmacyOrg.name },
    },
    {
      category: 'RFQ',
      action: 'EXPIRING',
      title: 'RFQ deadline approaching',
      message:
        'Cold Chain Vaccines — Q3 (RFQ-2026-00003) closes in less than 24 hours — submit your quotation.',
      organizationId: supplierOrg1.id,
      actorName: 'System',
      createdAt: ago(0.1),
      ...entity('RFQ-2026-00003'),
      data: { rfqNumber: 'RFQ-2026-00003', actorOrgName: pharmacyOrg.name },
    },

    // -----------------------------------------------------------------------
    // Supplier 2 (PharmaDistributors Ltd.)
    // -----------------------------------------------------------------------
    {
      category: 'RFQ',
      action: 'INVITED',
      title: 'New request for quotation',
      message:
        'HealthCare Pharmacy invited you to quote on Surgical Consumables Restock (RFQ-2026-00004).',
      organizationId: supplierOrg2.id,
      actorId: supplierOwner2.id,
      actorName: supplier2Name,
      createdAt: ago(6),
      ...entity('RFQ-2026-00004'),
      data: { rfqNumber: 'RFQ-2026-00004', actorOrgName: pharmacyOrg.name },
    },
    {
      category: 'SUPPLIER',
      action: 'DECLINED',
      title: 'RFQ invitation declined',
      message: 'Surgical Consumables Restock (RFQ-2026-00004) was declined.',
      organizationId: supplierOrg2.id,
      actorId: supplierOwner2.id,
      actorName: supplier2Name,
      createdAt: ago(1),
      ...entity('RFQ-2026-00004'),
      data: { rfqNumber: 'RFQ-2026-00004', actorOrgName: pharmacyOrg.name },
    },
    {
      category: 'QUOTATION',
      action: 'SUBMITTED',
      title: 'Quotation submitted',
      message:
        'Submitted your quotation for Insulin & Diabetic Supplies (RFQ-2026-00005).',
      organizationId: supplierOrg2.id,
      actorId: supplierOwner2.id,
      actorName: supplier2Name,
      createdAt: ago(2.5),
      ...entity('RFQ-2026-00005'),
      data: { rfqNumber: 'RFQ-2026-00005', actorOrgName: pharmacyOrg.name },
    },
  ];

  await prisma.activity.createMany({ data: rows });

  console.log(
    `   ✅ ${rows.length} activity records created (pharmacy + 2 suppliers)`,
  );
}
