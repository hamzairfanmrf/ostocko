/**
 * prisma/seed/verification.seed.ts
 *
 * Enables the global organization verification policy (GRACE_PERIOD, 30 days)
 * and seeds a verification scenario per account so every state can be tested
 * without registering a new organization each time.
 *
 * All seeded users share the password: Admin@12345
 *
 * Scenario matrix:
 *   - HealthCare Pharmacy      (owner@healthcare-pharmacy.com)  VERIFIED
 *   - MedSupply Inc.           (owner@medsupply.com)            VERIFIED
 *   - PharmaDistributors Ltd.  (owner@pharmadist.com)           PENDING, grace deadline future  → marketplace allowed
 *   - EverGreen Pharmacy       (owner@evergreen-pharmacy.com)   PENDING, grace deadline expired → marketplace denied
 *   - Nova Pharmacy            (owner@nova-pharmacy.com)        UNDER_REVIEW (3 docs: APPROVED / PENDING / REJECTED)
 *   - Apex Pharma Supply       (owner@apex-pharmasupply.com)    ACTION_REQUIRED (in grace)
 *   - Bright Med Supply        (owner@bright-medsupply.com)      PENDING, never submitted → automatic grace window (allowed)
 *   - Sterling Healthcare      (owner@sterling-healthcare.com)  SUSPENDED (never verified)
 *   - Meridian Meds            (owner@meridian-meds.com)        SUSPENDED
 */
import * as bcrypt from 'bcrypt';
import type { PrismaClient, Organization } from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const inDays = (d: number) => new Date(Date.now() + d * DAY);

interface SeedVerificationInput {
  pharmacyOrg: Organization;
  supplierOrg1: Organization;
  supplierOrg2: Organization;
  noSubOrg: Organization;
  orgAdmin: { id: string };
}

interface ScenarioOrg {
  org: Organization;
  ownerId: string;
}

async function createScenarioOrg(
  prisma: PrismaClient,
  orgAdminId: string,
  data: {
    name: string;
    slug: string;
    type: 'PHARMACY' | 'SUPPLIER';
    email: string;
    ownerEmail: string;
    ownerFirstName: string;
    ownerLastName: string;
  },
): Promise<ScenarioOrg> {
  const org = await prisma.organization.create({
    data: {
      name: data.name,
      slug: data.slug,
      type: data.type,
      status: 'ACTIVE',
      email: data.email,
      phone: '+1-555-0600',
      address: '1000 Test Avenue',
      city: 'Ottawa',
      municipality: 'Centretown',
      state: 'Ontario',
      country: 'Canada',
      pinCode: 'K1P 1A4',
      currency: 'CAD',
      discoveryScope: data.type === 'SUPPLIER' ? 'CITY' : undefined,
      taxId: `TAX-${data.slug.toUpperCase().replace(/-/g, '-')}`,
      approvedAt: new Date(),
    },
  });

  const hash = await bcrypt.hash('Admin@12345', 12);
  const owner = await prisma.user.create({
    data: {
      email: data.ownerEmail,
      passwordHash: hash,
      firstName: data.ownerFirstName,
      lastName: data.ownerLastName,
      userType: 'ORGANIZATION',
      roleId: orgAdminId,
      emailVerified: true,
      isActive: true,
      organizationId: org.id,
    },
  });

  await prisma.organization.update({
    where: { id: org.id },
    data: { ownerId: owner.id },
  });

  return { org, ownerId: owner.id };
}

export async function seedVerification(
  prisma: PrismaClient,
  { pharmacyOrg, supplierOrg1, supplierOrg2, noSubOrg, orgAdmin }: SeedVerificationInput,
): Promise<void> {
  console.log('🛡️  Seeding organization verification scenarios...');

  const platformAdmin = await prisma.user.findUnique({
    where: { email: 'admin@pharmaproc.com' },
    select: { id: true },
  });
  const reviewedBy = platformAdmin?.id ?? null;

  // Global policy: enable with a 30-day grace period.
  const settings = await prisma.platformSettings.findFirst();
  if (settings) {
    await prisma.platformSettings.update({
      where: { id: settings.id },
      data: {
        organizationVerificationEnabled: true,
        organizationVerificationActivationPolicy: 'GRACE_PERIOD',
        organizationVerificationGracePeriodDays: 30,
      },
    });
  }

  // Document requirements — all three enabled and required.
  for (const documentType of ['REGISTRE_DE_COMMERCE', 'NIF', 'NIS'] as const) {
    await prisma.organizationVerificationDocumentRequirement.upsert({
      where: { documentType },
      update: { requirement: 'REQUIRED', enabled: true },
      create: { documentType, requirement: 'REQUIRED', enabled: true },
    });
  }

  // -------------------------------------------------------------------------
  // Existing demo orgs — keep RFQ/marketplace flows working.
  // -------------------------------------------------------------------------
  await prisma.organizationVerification.createMany({
    data: [
      {
        organizationId: pharmacyOrg.id,
        status: 'VERIFIED',
        submittedAt: ago(30),
        verifiedAt: ago(25),
        reviewedBy,
      },
      {
        organizationId: supplierOrg1.id,
        status: 'VERIFIED',
        submittedAt: ago(40),
        verifiedAt: ago(38),
        reviewedBy,
      },
      {
        organizationId: supplierOrg2.id,
        status: 'PENDING_VERIFICATION',
        submittedAt: ago(2),
        verificationDeadline: inDays(30),
      },
      {
        organizationId: noSubOrg.id,
        status: 'PENDING_VERIFICATION',
        submittedAt: ago(10),
        verificationDeadline: ago(1),
      },
    ],
  });

  // -------------------------------------------------------------------------
  // New scenario orgs — one account per verification state.
  // -------------------------------------------------------------------------
  const nova = await createScenarioOrg(prisma, orgAdmin.id, {
    name: 'Nova Pharmacy',
    slug: 'nova-pharmacy',
    type: 'PHARMACY',
    email: 'contact@nova-pharmacy.com',
    ownerEmail: 'owner@nova-pharmacy.com',
    ownerFirstName: 'Nina',
    ownerLastName: 'Vo',
  });
  const apex = await createScenarioOrg(prisma, orgAdmin.id, {
    name: 'Apex Pharma Supply',
    slug: 'apex-pharma-supply',
    type: 'SUPPLIER',
    email: 'contact@apex-pharmasupply.com',
    ownerEmail: 'owner@apex-pharmasupply.com',
    ownerFirstName: 'Alan',
    ownerLastName: 'Price',
  });
  const bright = await createScenarioOrg(prisma, orgAdmin.id, {
    name: 'Bright Med Supply',
    slug: 'bright-med-supply',
    type: 'SUPPLIER',
    email: 'contact@bright-medsupply.com',
    ownerEmail: 'owner@bright-medsupply.com',
    ownerFirstName: 'Brian',
    ownerLastName: 'Lux',
  });
  const sterling = await createScenarioOrg(prisma, orgAdmin.id, {
    name: 'Sterling Healthcare',
    slug: 'sterling-healthcare',
    type: 'PHARMACY',
    email: 'contact@sterling-healthcare.com',
    ownerEmail: 'owner@sterling-healthcare.com',
    ownerFirstName: 'Sara',
    ownerLastName: 'Ling',
  });
  const meridian = await createScenarioOrg(prisma, orgAdmin.id, {
    name: 'Meridian Meds',
    slug: 'meridian-meds',
    type: 'SUPPLIER',
    email: 'contact@meridian-meds.com',
    ownerEmail: 'owner@meridian-meds.com',
    ownerFirstName: 'Mona',
    ownerLastName: 'Reid',
  });

  await prisma.organizationVerification.createMany({
    data: [
      {
        organizationId: nova.org.id,
        status: 'UNDER_REVIEW',
        submittedAt: ago(3),
        verificationDeadline: inDays(25),
        reviewedBy,
      },
      {
        organizationId: apex.org.id,
        status: 'ACTION_REQUIRED',
        submittedAt: ago(5),
        verificationDeadline: inDays(20),
        reviewedBy,
        actionRequiredReason: 'The NIS certificate could not be read clearly. Please re-upload a high-resolution scan.',
      },
      {
        organizationId: bright.org.id,
        status: 'PENDING_VERIFICATION',
        submittedAt: null,
        verificationDeadline: null,
      },
      {
        organizationId: sterling.org.id,
        status: 'SUSPENDED',
        submittedAt: ago(15),
        suspendedAt: ago(1),
        reviewedBy,
        suspendedReason: 'Repeated submission of fraudulent documentation. Contact support to appeal.',
      },
      {
        organizationId: meridian.org.id,
        status: 'SUSPENDED',
        submittedAt: ago(20),
        verifiedAt: ago(12),
        suspendedAt: ago(2),
        reviewedBy,
        suspendedReason: 'Verification was revoked after the annual re-check failed.',
      },
    ],
  });

  // Nova (UNDER_REVIEW): one document per review status.
  const novaVerification = await prisma.organizationVerification.findUniqueOrThrow({
    where: { organizationId: nova.org.id },
  });

  const docs: {
    documentType: 'REGISTRE_DE_COMMERCE' | 'NIF' | 'NIS';
    fileName: string;
    documentNumber: string;
    reviewStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
    rejectionReason?: string;
  }[] = [
    {
      documentType: 'REGISTRE_DE_COMMERCE',
      fileName: 'registre-de-commerce-nova.pdf',
      documentNumber: 'RC/DLA/2023/4521',
      reviewStatus: 'APPROVED',
    },
    {
      documentType: 'NIF',
      fileName: 'nif-nova.pdf',
      documentNumber: 'NIF-M1234567890A',
      reviewStatus: 'PENDING',
    },
    {
      documentType: 'NIS',
      fileName: 'nis-nova.pdf',
      documentNumber: 'NIS-2023/987654',
      reviewStatus: 'REJECTED',
      rejectionReason: 'Blurry scan — the NIS number is not legible. Please upload a clearer copy.',
    },
  ];

  for (const doc of docs) {
    await prisma.organizationVerificationDocument.create({
      data: {
        organizationId: nova.org.id,
        verificationId: novaVerification.id,
        documentType: doc.documentType,
        documentNumber: doc.documentNumber,
        fileName: doc.fileName,
        reviewStatus: doc.reviewStatus,
        rejectionReason: doc.rejectionReason ?? null,
        uploadedAt: ago(3),
        reviewedAt: doc.reviewStatus === 'PENDING' ? null : ago(1),
        reviewedBy: doc.reviewStatus === 'PENDING' ? null : reviewedBy,
      },
    });
  }

  // Verified demo orgs (healthcare-pharmacy, medsupply-inc): verification is
  // derived from the document process, so these orgs must own every required
  // document. Without them the "Verified" badge would contradict "Missing docs".
  const verifiedDocSpecs: {
    documentType: 'REGISTRE_DE_COMMERCE' | 'NIF' | 'NIS';
    fileName: string;
    documentNumber: string;
  }[] = [
    {
      documentType: 'REGISTRE_DE_COMMERCE',
      fileName: 'registre-de-commerce.pdf',
      documentNumber: 'RC/DLA/2021/1042',
    },
    {
      documentType: 'NIF',
      fileName: 'nif.pdf',
      documentNumber: 'NIF-P1234567890B',
    },
    {
      documentType: 'NIS',
      fileName: 'nis.pdf',
      documentNumber: 'NIS-2021/112233',
    },
  ];

  for (const orgId of [pharmacyOrg.id, supplierOrg1.id]) {
    const verification =
      await prisma.organizationVerification.findUniqueOrThrow({
        where: { organizationId: orgId },
      });
    for (const doc of verifiedDocSpecs) {
      await prisma.organizationVerificationDocument.create({
        data: {
          organizationId: orgId,
          verificationId: verification.id,
          documentType: doc.documentType,
          documentNumber: doc.documentNumber,
          fileName: doc.fileName,
          reviewStatus: 'APPROVED',
          uploadedAt: ago(40),
          reviewedAt: ago(30),
          reviewedBy,
        },
      });
    }
  }

  console.log('   ✅ Verification policy: GRACE_PERIOD / 30 days / 3 documents (all REQUIRED)');
  console.log('   ✅ 9 organizations seeded across all verification states (all users: Admin@12345)');
  console.log('      VERIFIED:      healthcare-pharmacy, medsupply-inc (with all 3 approved documents)');
  console.log('      GRACE OK:      pharmadistributors-ltd (owner@pharmadist.com)');
  console.log('      GRACE EXPIRED: evergreen-pharmacy (owner@evergreen-pharmacy.com)');
  console.log('      NO DEADLINE:   bright-med-supply (owner@bright-medsupply.com)');
  console.log('      UNDER_REVIEW:  nova-pharmacy (owner@nova-pharmacy.com)');
  console.log('      ACTION_REQUIRED: apex-pharma-supply (owner@apex-pharmasupply.com)');
  console.log('      SUSPENDED:     sterling-healthcare (owner@sterling-healthcare.com)');
  console.log('      SUSPENDED:     meridian-meds (owner@meridian-meds.com)');
  console.log('   ✅ Nova Pharmacy has 3 documents (APPROVED / PENDING / REJECTED)');
}
