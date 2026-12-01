import type { PrismaClient } from '../../src/prisma/generated/client.js';
import type { SeededOrganizations } from './organizations.seed.js';

export async function seedExternalSuppliers(
  prisma: PrismaClient,
  orgs: Pick<SeededOrganizations, 'pharmacyOrg'>,
): Promise<void> {
  console.log('🏢 Seeding external suppliers...');

  await prisma.externalSupplier.create({
    data: {
      name: 'Global Pharma Corp',
      email: 'orders@globalpharma.com',
      phone: '+1-555-1000',
      address: '100 Industrial Parkway',
      city: 'Toronto',
      state: 'Ontario',
      country: 'Canada',
      taxId: 'TAX-EXT-001',
      contactPerson: 'John Smith',
      contactEmail: 'john@globalpharma.com',
      contactPhone: '+1-555-1001',
      status: 'ACTIVE',
      pharmacyId: orgs.pharmacyOrg.id,
    },
  });

  await prisma.externalSupplier.create({
    data: {
      name: 'Local Medics Supply',
      email: 'info@localmedics.ca',
      phone: '+1-555-2000',
      address: '50 Wellness Street',
      city: 'Montreal',
      municipality: 'Ville-Marie',
      state: 'Quebec',
      country: 'Canada',
      contactPerson: 'Marie Leclerc',
      contactEmail: 'marie@localmedics.ca',
      status: 'ACTIVE',
      pharmacyId: orgs.pharmacyOrg.id,
    },
  });

  // Minimal record — only the required name, exercises sparse-data handling.
  await prisma.externalSupplier.create({
    data: {
      name: 'Quality Rx Distributors',
      email: 'sales@qualityrx.com',
      status: 'ACTIVE',
      pharmacyId: orgs.pharmacyOrg.id,
    },
  });

  // Full-detail west-coast supplier with website + notes.
  await prisma.externalSupplier.create({
    data: {
      name: 'Pacific Rim Medical Supplies',
      email: 'sales@pacificrimmed.com',
      phone: '+1-604-555-3000',
      address: '780 Terminal Avenue',
      city: 'Vancouver',
      municipality: 'Strathcona',
      state: 'British Columbia',
      country: 'Canada',
      taxId: 'TAX-EXT-004',
      website: 'https://pacificrimmed.example.com',
      contactPerson: 'Emily Chen',
      contactEmail: 'emily@pacificrimmed.com',
      contactPhone: '+1-604-555-3001',
      notes: 'Preferred for bulk orders. Net-30 payment terms.',
      status: 'ACTIVE',
      pharmacyId: orgs.pharmacyOrg.id,
    },
  });

  // Cross-border supplier kept INACTIVE — hidden from the default list.
  await prisma.externalSupplier.create({
    data: {
      name: 'CrossBorder Remedies',
      email: 'orders@crossborderremedies.com',
      phone: '+1-206-555-4000',
      address: '401 Pike Street, Suite 1500',
      city: 'Seattle',
      state: 'Washington',
      country: 'United States',
      taxId: 'TAX-EXT-005',
      contactPerson: 'David Ortiz',
      contactEmail: 'david@crossborderremedies.com',
      notes: 'On hold pending import licence renewal.',
      status: 'INACTIVE',
      pharmacyId: orgs.pharmacyOrg.id,
    },
  });

  console.log('   ✅ 5 external suppliers created');
}
