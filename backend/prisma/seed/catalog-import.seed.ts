import { createHash } from 'node:crypto';
import type { PrismaClient } from '../../src/prisma/generated/client.js';
import type { SeededOrganizations } from './organizations.seed.js';
import type { SeededUsers } from './users.seed.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const hash = (val: string) => createHash('sha256').update(val).digest('hex');

export async function seedCatalogImports(
  prisma: PrismaClient,
  orgs: Pick<SeededOrganizations, 'pharmacyOrg'>,
  users: Pick<SeededUsers, 'pharmacyOwner'>,
): Promise<void> {
  console.log('📥 Seeding catalog imports...');

  const externalSuppliers = await prisma.externalSupplier.findMany({
    where: { pharmacyId: orgs.pharmacyOrg.id },
  });

  const globalPharma = externalSuppliers.find((s) => s.name === 'Global Pharma Corp');
  const localMedics = externalSuppliers.find((s) => s.name === 'Local Medics Supply');
  const qualityRx = externalSuppliers.find((s) => s.name === 'Quality Rx Distributors');

  if (!globalPharma || !localMedics || !qualityRx) {
    throw new Error('catalog-import.seed: expected external suppliers to exist');
  }

  // 1 — PENDING (file upload, not yet processed)
  await prisma.catalog.create({
    data: {
      name: 'Global Pharma Q3 Catalog',
      sourceType: 'FILE',
      fileName: 'global-pharma-q3.pdf',
      mimeType: 'application/pdf',
      contentHash: hash('global-pharma-q3-2026'),
      status: 'PENDING',
      pharmacyId: orgs.pharmacyOrg.id,
      externalSupplierId: globalPharma.id,
      createdById: users.pharmacyOwner.id,
      createdAt: ago(2),
    },
  });

  // 2 — OCR_PROCESSING (OCR in progress)
  await prisma.catalog.create({
    data: {
      name: 'Local Medics Summer Catalog',
      sourceType: 'FILE',
      fileName: 'local-medics-summer.png',
      mimeType: 'image/png',
      contentHash: hash('local-medics-summer-2026'),
      status: 'OCR_PROCESSING',
      ocrRequestId: 'seed-ocr-req-001',
      queuedAt: ago(0.5),
      pharmacyId: orgs.pharmacyOrg.id,
      externalSupplierId: localMedics.id,
      createdById: users.pharmacyOwner.id,
    },
  });

  // 3 — CLASSIFYING (AI extraction in progress)
  await prisma.catalog.create({
    data: {
      name: 'Quality Rx Classifying',
      sourceType: 'FILE',
      fileName: 'quality-rx-classifying.pdf',
      mimeType: 'application/pdf',
      contentHash: hash('quality-rx-classifying-2026'),
      status: 'CLASSIFYING',
      ocrRequestId: 'seed-ocr-req-002',
      queuedAt: ago(0.3),
      pharmacyId: orgs.pharmacyOrg.id,
      externalSupplierId: qualityRx.id,
      createdById: users.pharmacyOwner.id,
    },
  });

  // 4 — REVIEW_REQUIRED (processed, products extracted)
  const catalog3 = await prisma.catalog.create({
    data: {
      name: 'Quality Rx Essentials',
      sourceType: 'TEXT',
      rawText: 'Paracetamol 500mg — $5.50\nAmoxicillin 250mg — $12.00\nCetirizine 10mg — $3.25',
      contentHash: hash('quality-rx-essentials-2026'),
      status: 'REVIEW_REQUIRED',
      processedAt: ago(1),
      supplierName: 'Quality Rx Distributors',
      supplierEmail: 'sales@qualityrx.com',
      pharmacyId: orgs.pharmacyOrg.id,
      externalSupplierId: qualityRx.id,
      createdById: users.pharmacyOwner.id,
      createdAt: ago(1.5),
    },
    include: { products: true },
  });

  await prisma.catalogProduct.createMany({
    data: [
      {
        catalogId: catalog3.id,
        productName: 'Paracetamol 500mg',
        unitPrice: 5.50,
        quantity: 1000,
        manufacturer: 'Quality Rx',
        expiryDate: new Date('2027-06-01'),
      },
      {
        catalogId: catalog3.id,
        productName: 'Amoxicillin 250mg',
        unitPrice: 12.00,
        discountPercent: 5.00,
        quantity: 500,
        manufacturer: 'Quality Rx',
        expiryDate: new Date('2027-03-01'),
      },
      {
        catalogId: catalog3.id,
        productName: 'Cetirizine 10mg',
        unitPrice: 3.25,
        quantity: 2000,
        freeQuantity: 100,
        manufacturer: 'Quality Rx',
        expiryDate: new Date('2027-09-01'),
      },
    ],
  });

  // 5 — COMPLETED (reviewed and confirmed)
  const catalog4 = await prisma.catalog.create({
    data: {
      name: 'Global Pharma H1 2026',
      sourceType: 'FILE',
      fileName: 'global-pharma-h1-2026.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      contentHash: hash('global-pharma-h1-2026'),
      status: 'COMPLETED',
      processedAt: ago(10),
      confirmedById: users.pharmacyOwner.id,
      confirmedAt: ago(8),
      pharmacyId: orgs.pharmacyOrg.id,
      externalSupplierId: globalPharma.id,
      createdById: users.pharmacyOwner.id,
      createdAt: ago(12),
    },
    include: { products: true },
  });

  await prisma.catalogProduct.createMany({
    data: [
      {
        catalogId: catalog4.id,
        productName: 'Insulin Glargine 100IU/mL',
        unitPrice: 28.50,
        quantity: 500,
        manufacturer: 'Global Pharma Corp',
        expiryDate: new Date('2027-12-01'),
      },
      {
        catalogId: catalog4.id,
        productName: 'Glucose Test Strips',
        unitPrice: 0.38,
        discountPercent: 10.00,
        quantity: 10000,
        freeQuantity: 500,
        manufacturer: 'Global Pharma Corp',
        expiryDate: new Date('2027-08-01'),
      },
      {
        catalogId: catalog4.id,
        productName: 'Lancets 28G',
        unitPrice: 0.12,
        quantity: 20000,
        manufacturer: 'Global Pharma Corp',
        expiryDate: new Date('2028-01-01'),
      },
    ],
  });

  // 6 — FAILED (OCR processing error)
  await prisma.catalog.create({
    data: {
      name: 'Local Medics Winter Catalog (corrupted)',
      sourceType: 'FILE',
      fileName: 'local-medics-winter-corrupted.pdf',
      mimeType: 'application/pdf',
      contentHash: hash('local-medics-winter-corrupted'),
      status: 'FAILED',
      errorMessage: 'Unable to extract text from file — unsupported format or corrupted PDF',
      processedAt: ago(3),
      pharmacyId: orgs.pharmacyOrg.id,
      externalSupplierId: localMedics.id,
      createdById: users.pharmacyOwner.id,
      createdAt: ago(4),
    },
  });

  console.log('   ✅ 6 catalog imports created (PENDING, OCR_PROCESSING, CLASSIFYING, REVIEW_REQUIRED, COMPLETED, FAILED)');
}
