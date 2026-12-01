/**
 * prisma/seed/notification.seed.ts
 * Seeds realistic in-app notifications for the demo data so the frontend
 * has content to display on first load.  Every NotificationType is exercised
 * and a mix of read / unread states is produced.
 */
import type { PrismaClient, User, Organization } from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);

interface SeedNotificationInput {
  pharmacyOrg: Organization;
  pharmacyOwner: User;
  pharmacyStaff: User;
  supplierOrg1: Organization;
  supplierOwner1: User;
  supplierOrg2: Organization;
  supplierOwner2: User;
}

export async function seedNotifications(
  prisma: PrismaClient,
  input: SeedNotificationInput,
): Promise<void> {
  console.log('🔔 Seeding notifications...');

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

  const getRfqId = (num: string) => rfqMap.get(num)?.id ?? 'unknown';
  const getRfqDeadline = (num: string) => rfqMap.get(num)?.deadline ?? null;

  await prisma.notification.createMany({
    data: [
      // -----------------------------------------------------------------------
      // Pharmacy — received quotations and supplier activity
      // -----------------------------------------------------------------------
      {
        type: 'QUOTATION_RECEIVED',
        channel: 'BOTH',
        title: 'New quotation received',
        message: 'MedSupply Inc. submitted a quotation for Cold Chain Vaccines — Q3 (RFQ-2026-00003).',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: false,
        createdAt: ago(0.5),
        data: {
          rfqId: getRfqId('RFQ-2026-00003'),
          rfqNumber: 'RFQ-2026-00003',
          rfqTitle: 'Cold Chain Vaccines — Q3',
          actorOrgName: supplierOrg1.name,
        },
      },
      {
        type: 'SUPPLIER_DECLINED',
        channel: 'BOTH',
        title: 'A supplier declined your RFQ',
        message: 'PharmaDistributors Ltd. declined your Surgical Consumables Restock (RFQ-2026-00004).',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: false,
        createdAt: ago(1),
        data: {
          rfqId: getRfqId('RFQ-2026-00004'),
          rfqNumber: 'RFQ-2026-00004',
          rfqTitle: 'Surgical Consumables Restock',
          actorOrgName: supplierOrg2.name,
        },
      },
      {
        type: 'QUOTATION_UPDATED',
        channel: 'BOTH',
        title: 'A quotation was updated',
        message: 'MedSupply Inc. updated their quotation for Insulin & Diabetic Supplies (RFQ-2026-00005).',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: true,
        createdAt: ago(2),
        data: {
          rfqId: getRfqId('RFQ-2026-00005'),
          rfqNumber: 'RFQ-2026-00005',
          rfqTitle: 'Insulin & Diabetic Supplies',
          actorOrgName: supplierOrg1.name,
        },
      },
      {
        type: 'QUOTATION_RECEIVED',
        channel: 'BOTH',
        title: 'New quotation received',
        message: 'PharmaDistributors Ltd. submitted a quotation for Insulin & Diabetic Supplies (RFQ-2026-00005).',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: true,
        readAt: ago(0.5),
        createdAt: ago(2.5),
        data: {
          rfqId: getRfqId('RFQ-2026-00005'),
          rfqNumber: 'RFQ-2026-00005',
          rfqTitle: 'Insulin & Diabetic Supplies',
          actorOrgName: supplierOrg2.name,
        },
      },
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'RFQ sent successfully',
        message: 'Insulin & Diabetic Supplies (RFQ-2026-00005) has been sent to 2 suppliers.',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: true,
        readAt: ago(4),
        createdAt: ago(5),
        data: {
          rfqId: getRfqId('RFQ-2026-00005'),
          rfqNumber: 'RFQ-2026-00005',
          rfqTitle: 'Insulin & Diabetic Supplies',
          actorOrgName: pharmacyOrg.name,
        },
      },
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'RFQ sent successfully',
        message: 'Surgical Consumables Restock (RFQ-2026-00004) has been sent to 2 suppliers.',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: true,
        readAt: ago(2),
        createdAt: ago(2),
        data: {
          rfqId: getRfqId('RFQ-2026-00004'),
          rfqNumber: 'RFQ-2026-00004',
          rfqTitle: 'Surgical Consumables Restock',
          actorOrgName: pharmacyOrg.name,
        },
      },
      // Also notify pharmacy staff (read)
      {
        type: 'QUOTATION_RECEIVED',
        channel: 'IN_APP',
        title: 'New quotation received',
        message: 'MedSupply Inc. submitted a quotation for Cold Chain Vaccines — Q3.',
        organizationId: pharmacyOrg.id,
        userId: pharmacyStaff.id,
        isRead: true,
        readAt: ago(0.3),
        createdAt: ago(0.5),
        data: {
          rfqId: getRfqId('RFQ-2026-00003'),
          rfqNumber: 'RFQ-2026-00003',
          rfqTitle: 'Cold Chain Vaccines — Q3',
          actorOrgName: supplierOrg1.name,
        },
      },

      // -----------------------------------------------------------------------
      // Catalog import notifications
      // -----------------------------------------------------------------------
      {
        type: 'CATALOG_PROCESSED',
        channel: 'BOTH',
        title: 'Catalog processed — review required',
        message: 'Catalog "Quality Rx Essentials" processed with 3 product(s). Review and confirm.',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: false,
        createdAt: ago(1),
        data: {
          rfqTitle: 'Quality Rx Essentials',
          actorOrgName: 'Quality Rx Distributors',
          itemCount: 3,
        },
      },
      {
        type: 'CATALOG_PROCESSED',
        channel: 'IN_APP',
        title: 'Catalog processed — review required',
        message: 'Catalog "Quality Rx Essentials" processed with 3 product(s).',
        organizationId: pharmacyOrg.id,
        userId: pharmacyStaff.id,
        isRead: true,
        readAt: ago(0.8),
        createdAt: ago(1),
        data: {
          rfqTitle: 'Quality Rx Essentials',
          actorOrgName: 'Quality Rx Distributors',
          itemCount: 3,
        },
      },
      {
        type: 'CATALOG_FAILED',
        channel: 'BOTH',
        title: 'Catalog processing failed',
        message: 'Catalog "Local Medics Winter Catalog (corrupted)" processing failed. Unable to extract text from file.',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: false,
        createdAt: ago(3),
        data: {
          rfqTitle: 'Local Medics Winter Catalog (corrupted)',
          rfqNumber: 'Unable to extract text from file — unsupported format or corrupted PDF',
        },
      },
      {
        type: 'CATALOG_CONFIRMED',
        channel: 'IN_APP',
        title: 'Catalog confirmed',
        message: 'Catalog "Global Pharma H1 2026" has been confirmed and is ready for use.',
        organizationId: pharmacyOrg.id,
        userId: pharmacyOwner.id,
        isRead: true,
        readAt: ago(7),
        createdAt: ago(8),
        data: {
          rfqTitle: 'Global Pharma H1 2026',
        },
      },
      {
        type: 'CATALOG_CONFIRMED',
        channel: 'IN_APP',
        title: 'Catalog confirmed',
        message: 'Catalog "Global Pharma H1 2026" has been confirmed.',
        organizationId: pharmacyOrg.id,
        userId: pharmacyStaff.id,
        isRead: false,
        createdAt: ago(8),
        data: {
          rfqTitle: 'Global Pharma H1 2026',
        },
      },

      // -----------------------------------------------------------------------
      // Organization approval notification
      // -----------------------------------------------------------------------
      {
        type: 'ORG_APPROVED',
        channel: 'BOTH',
        title: 'Organization approved',
        message: 'Your supplier organization MedSupply Inc. has been approved on the platform.',
        organizationId: supplierOrg1.id,
        userId: supplierOwner1.id,
        isRead: true,
        readAt: ago(30),
        createdAt: ago(31),
      },

      // -----------------------------------------------------------------------
      // Supplier 1 (MedSupply Inc.) — RFQ invitations and awards
      // -----------------------------------------------------------------------
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'New request for quotation',
        message: 'HealthCare Pharmacy invited you to quote on Cold Chain Vaccines — Q3 (RFQ-2026-00003).',
        organizationId: supplierOrg1.id,
        userId: supplierOwner1.id,
        isRead: false,
        createdAt: ago(1),
        data: {
          rfqId: getRfqId('RFQ-2026-00003'),
          rfqNumber: 'RFQ-2026-00003',
          rfqTitle: 'Cold Chain Vaccines — Q3',
          actorOrgName: pharmacyOrg.name,
          deadline: getRfqDeadline('RFQ-2026-00003'),
        },
      },
      {
        type: 'SUPPLIER_AWARDED',
        channel: 'BOTH',
        title: "You've been awarded",
        message: 'HealthCare Pharmacy awarded you the Insulin & Diabetic Supplies (RFQ-2026-00005).',
        organizationId: supplierOrg1.id,
        userId: supplierOwner1.id,
        isRead: false,
        createdAt: ago(0.5),
        data: {
          rfqId: getRfqId('RFQ-2026-00005'),
          rfqNumber: 'RFQ-2026-00005',
          rfqTitle: 'Insulin & Diabetic Supplies',
          actorOrgName: pharmacyOrg.name,
        },
      },
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'New request for quotation',
        message: 'HealthCare Pharmacy invited you to quote on Surgical Consumables Restock (RFQ-2026-00004).',
        organizationId: supplierOrg1.id,
        userId: supplierOwner1.id,
        isRead: true,
        readAt: ago(1.5),
        createdAt: ago(2),
        data: {
          rfqId: getRfqId('RFQ-2026-00004'),
          rfqNumber: 'RFQ-2026-00004',
          rfqTitle: 'Surgical Consumables Restock',
          actorOrgName: pharmacyOrg.name,
          deadline: getRfqDeadline('RFQ-2026-00004'),
        },
      },
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'New request for quotation',
        message: 'HealthCare Pharmacy invited you to quote on Insulin & Diabetic Supplies (RFQ-2026-00005).',
        organizationId: supplierOrg1.id,
        userId: supplierOwner1.id,
        isRead: true,
        readAt: ago(4),
        createdAt: ago(5),
        data: {
          rfqId: getRfqId('RFQ-2026-00005'),
          rfqNumber: 'RFQ-2026-00005',
          rfqTitle: 'Insulin & Diabetic Supplies',
          actorOrgName: pharmacyOrg.name,
          deadline: getRfqDeadline('RFQ-2026-00005'),
        },
      },
      {
        type: 'PROCUREMENT_CLOSED',
        channel: 'BOTH',
        title: 'Procurement closed',
        message: 'Bandages & Wound Care (RFQ-2026-00006) has been closed.',
        organizationId: supplierOrg1.id,
        userId: supplierOwner1.id,
        isRead: true,
        readAt: ago(15),
        createdAt: ago(20),
        data: {
          rfqId: getRfqId('RFQ-2026-00006'),
          rfqNumber: 'RFQ-2026-00006',
          rfqTitle: 'Bandages & Wound Care',
          actorOrgName: pharmacyOrg.name,
        },
      },
      {
        type: 'RFQ_EXPIRING',
        channel: 'BOTH',
        title: 'RFQ deadline approaching',
        message: 'Cold Chain Vaccines — Q3 (RFQ-2026-00003) closes in less than 24 hours — submit your quotation.',
        organizationId: supplierOrg1.id,
        userId: supplierOwner1.id,
        isRead: false,
        createdAt: ago(0.1),
        data: {
          rfqId: getRfqId('RFQ-2026-00003'),
          rfqNumber: 'RFQ-2026-00003',
          rfqTitle: 'Cold Chain Vaccines — Q3',
          actorOrgName: pharmacyOrg.name,
          deadline: getRfqDeadline('RFQ-2026-00003'),
        },
      },

      // -----------------------------------------------------------------------
      // Supplier 2 (PharmaDistributors Ltd.) — invitations and decline
      // -----------------------------------------------------------------------
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'New request for quotation',
        message: 'HealthCare Pharmacy invited you to quote on Cold Chain Vaccines — Q3 (RFQ-2026-00003).',
        organizationId: supplierOrg2.id,
        userId: supplierOwner2.id,
        isRead: false,
        createdAt: ago(1),
        data: {
          rfqId: getRfqId('RFQ-2026-00003'),
          rfqNumber: 'RFQ-2026-00003',
          rfqTitle: 'Cold Chain Vaccines — Q3',
          actorOrgName: pharmacyOrg.name,
          deadline: getRfqDeadline('RFQ-2026-00003'),
        },
      },
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'New request for quotation',
        message: 'HealthCare Pharmacy invited you to quote on Surgical Consumables Restock (RFQ-2026-00004).',
        organizationId: supplierOrg2.id,
        userId: supplierOwner2.id,
        isRead: true,
        readAt: ago(1.8),
        createdAt: ago(2),
        data: {
          rfqId: getRfqId('RFQ-2026-00004'),
          rfqNumber: 'RFQ-2026-00004',
          rfqTitle: 'Surgical Consumables Restock',
          actorOrgName: pharmacyOrg.name,
          deadline: getRfqDeadline('RFQ-2026-00004'),
        },
      },
      {
        type: 'REQUEST_SENT',
        channel: 'BOTH',
        title: 'New request for quotation',
        message: 'HealthCare Pharmacy invited you to quote on Insulin & Diabetic Supplies (RFQ-2026-00005).',
        organizationId: supplierOrg2.id,
        userId: supplierOwner2.id,
        isRead: true,
        readAt: ago(4),
        createdAt: ago(5),
        data: {
          rfqId: getRfqId('RFQ-2026-00005'),
          rfqNumber: 'RFQ-2026-00005',
          rfqTitle: 'Insulin & Diabetic Supplies',
          actorOrgName: pharmacyOrg.name,
          deadline: getRfqDeadline('RFQ-2026-00005'),
        },
      },
    ],
  });

  console.log('26 notifications created (across pharmacy + 2 suppliers)');
}
