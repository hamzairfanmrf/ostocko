import { createHash } from 'node:crypto';
import type { PrismaClient, Organization, User } from '../../src/prisma/generated/client.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(Date.now() - d * DAY);

const hash = (val: string) => createHash('sha256').update(val).digest('hex');

interface SeedSupplierCatalogInput {
  supplierOrg1: Organization;
  supplierOrg2: Organization;
  supplierOwner1: User;
  supplierOwner2: User;
}

export async function seedSupplierCatalogs(
  prisma: PrismaClient,
  { supplierOrg1, supplierOrg2, supplierOwner1, supplierOwner2 }: SeedSupplierCatalogInput,
): Promise<void> {
  console.log('📚 Seeding platform supplier catalogs & products...');

  // Helper to create a COMPLETED supplier catalog with products
  const createCompletedCatalog = async (
    org: Organization,
    user: User,
    name: string,
    products: Array<{
      productName: string;
      unitPrice: number;
      currency?: string;
      quantity?: number;
      discountPercent?: number;
      promoQuantity?: number;
      freeQuantity?: number;
      manufacturer?: string;
      expiryDate?: Date;
      isActive?: boolean;
    }>,
  ) => {
    const catalog = await prisma.supplierCatalog.create({
      data: {
        name,
        sourceType: 'FILE',
        fileName: `${name.toLowerCase().replace(/\s+/g, '-')}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        contentHash: hash(`${org.slug}-${name}-2026`),
        status: 'COMPLETED',
        processedAt: ago(8),
        confirmedById: user.id,
        confirmedAt: ago(6),
        organizationId: org.id,
        createdById: user.id,
        createdAt: ago(12),
      },
    });

    await prisma.supplierProduct.createMany({
      data: products.map((p) => ({
        organizationId: org.id,
        catalogId: catalog.id,
        productName: p.productName,
        unitPrice: p.unitPrice,
        currency: p.currency ?? org.currency ?? 'CAD',
        quantity: p.quantity,
        discountPercent: p.discountPercent,
        promoQuantity: p.promoQuantity,
        freeQuantity: p.freeQuantity,
        manufacturer: p.manufacturer,
        expiryDate: p.expiryDate,
        isActive: true,
        createdById: user.id,
      })),
    });

    return catalog;
  };

  // ── MedSupply Inc. ───────────────────────────────────────────────────────
  await createCompletedCatalog(supplierOrg1, supplierOwner1, 'MedSupply Q4 2026 Catalogue', [
    { productName: 'Paracetamol 500mg', unitPrice: 4.2, quantity: 5000, manufacturer: 'MedSupply Labs', expiryDate: new Date('2027-12-01') },
    { productName: 'Ibuprofen 400mg', unitPrice: 6.8, quantity: 3000, discountPercent: 5, manufacturer: 'MedSupply Labs', expiryDate: new Date('2027-09-01') },
    { productName: 'Amoxicillin 500mg', unitPrice: 11.4, quantity: 2000, manufacturer: 'MedSupply Labs', expiryDate: new Date('2027-06-15') },
    { productName: 'Cetirizine 10mg', unitPrice: 3.1, quantity: 4000, freeQuantity: 200, manufacturer: 'MedSupply Labs', expiryDate: new Date('2027-11-01') },
    { productName: 'Omeprazole 20mg', unitPrice: 8.9, quantity: 1500, promoQuantity: 10, freeQuantity: 1, manufacturer: 'MedSupply Labs', expiryDate: new Date('2028-01-10') },
    { productName: 'Insulin Glargine 100IU/mL', unitPrice: 27.5, quantity: 800, manufacturer: 'MedSupply Bio', expiryDate: new Date('2027-08-20') },
  ]);

  // REVIEW_REQUIRED catalog for MedSupply (extracted but not confirmed yet)
  const medReview = await prisma.supplierCatalog.create({
    data: {
      name: 'MedSupply Emergency Stock',
      sourceType: 'TEXT',
      rawText: 'Diazepam 5mg — $2.10\nLoratadine 10mg — $4.00',
      contentHash: hash(`${supplierOrg1.slug}-emergency-stock-2026`),
      status: 'REVIEW_REQUIRED',
      processedAt: ago(1),
      organizationId: supplierOrg1.id,
      createdById: supplierOwner1.id,
      createdAt: ago(1.5),
    },
  });
  await prisma.supplierProduct.createMany({
    data: [
      { organizationId: supplierOrg1.id, catalogId: medReview.id, productName: 'Diazepam 5mg', unitPrice: 2.1, quantity: 1000, manufacturer: 'MedSupply Labs', expiryDate: new Date('2027-05-01'), isActive: true, createdById: supplierOwner1.id },
      { organizationId: supplierOrg1.id, catalogId: medReview.id, productName: 'Loratadine 10mg', unitPrice: 4.0, quantity: 2500, manufacturer: 'MedSupply Labs', expiryDate: new Date('2027-07-01'), isActive: true, createdById: supplierOwner1.id },
    ],
  });

  // PENDING catalog (upload not yet processed)
  await prisma.supplierCatalog.create({
    data: {
      name: 'MedSupply Pending Import',
      sourceType: 'FILE',
      fileName: 'pending-import.pdf',
      mimeType: 'application/pdf',
      contentHash: hash(`${supplierOrg1.slug}-pending-2026`),
      status: 'PENDING',
      organizationId: supplierOrg1.id,
      createdById: supplierOwner1.id,
      createdAt: ago(0.5),
    },
  });

  // Standalone products (no catalog) for MedSupply
  await prisma.supplierProduct.createMany({
    data: [
      { organizationId: supplierOrg1.id, productName: 'Surgical Mask (box 50)', unitPrice: 12.5, quantity: 10000, manufacturer: 'MedSupply Protect', isActive: true, createdById: supplierOwner1.id },
      { organizationId: supplierOrg1.id, productName: 'Nitrile Gloves M (box 100)', unitPrice: 18.0, quantity: 5000, manufacturer: 'MedSupply Protect', isActive: true, createdById: supplierOwner1.id },
      { organizationId: supplierOrg1.id, productName: 'Glucose Test Strips (50)', unitPrice: 22.0, quantity: 3000, discountPercent: 8, manufacturer: 'MedSupply Diagnostics', expiryDate: new Date('2027-10-01'), isActive: true, createdById: supplierOwner1.id },
    ],
  });

  // ── PharmaDistributors Ltd. ──────────────────────────────────────────────
  await createCompletedCatalog(supplierOrg2, supplierOwner2, 'PharmaDist 2026 Main Catalogue', [
    { productName: 'Azithromycin 250mg', unitPrice: 9.3, quantity: 3500, manufacturer: 'PharmaDist Labs', expiryDate: new Date('2027-10-15') },
    { productName: 'Metformin 850mg', unitPrice: 5.6, quantity: 6000, manufacturer: 'PharmaDist Labs', expiryDate: new Date('2028-02-01') },
    { productName: 'Atorvastatin 20mg', unitPrice: 7.2, quantity: 4000, discountPercent: 10, manufacturer: 'PharmaDist Labs', expiryDate: new Date('2027-12-15') },
    { productName: 'Salbutamol Inhaler 100mcg', unitPrice: 6.4, quantity: 1200, manufacturer: 'PharmaDist Respiratory', expiryDate: new Date('2027-09-30') },
    { productName: 'Sterile Gauze 10x10 (pack 10)', unitPrice: 3.3, quantity: 8000, manufacturer: 'PharmaDist Surgical', isActive: true, expiryDate: new Date('2028-03-01') },
    { productName: 'Heparin 5000IU/mL', unitPrice: 19.8, quantity: 600, promoQuantity: 5, freeQuantity: 1, manufacturer: 'PharmaDist Bio', expiryDate: new Date('2027-06-01') },
  ]);

  await prisma.supplierCatalog.create({
    data: {
      name: 'PharmaDist Cold Chain List',
      sourceType: 'FILE',
      fileName: 'cold-chain-list.pdf',
      mimeType: 'application/pdf',
      contentHash: hash(`${supplierOrg2.slug}-cold-chain-2026`),
      status: 'FAILED',
      errorMessage: 'OCR failed — scanned image resolution too low',
      processedAt: ago(2),
      organizationId: supplierOrg2.id,
      createdById: supplierOwner2.id,
      createdAt: ago(3),
    },
  });

  await prisma.supplierProduct.createMany({
    data: [
      { organizationId: supplierOrg2.id, productName: 'Syringe 5mL (box 100)', unitPrice: 15.0, quantity: 7000, manufacturer: 'PharmaDist Surgical', isActive: true, createdById: supplierOwner2.id },
      { organizationId: supplierOrg2.id, productName: 'Alcohol Swabs (200)', unitPrice: 8.2, quantity: 9000, manufacturer: 'PharmaDist Surgical', isActive: true, createdById: supplierOwner2.id },
      { organizationId: supplierOrg2.id, productName: 'Bandage Elastic 10cm', unitPrice: 2.4, quantity: 5000, manufacturer: 'PharmaDist Surgical', isActive: false, createdById: supplierOwner2.id }, // inactive example
    ],
  });

  console.log('   ✅ Supplier catalogs: 6 (COMPLETED×2, REVIEW_REQUIRED, PENDING, FAILED) + 6 standalone products');
}
