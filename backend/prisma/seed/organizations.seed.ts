import type { PrismaClient, Organization } from '../../src/prisma/generated/client.js';

export interface SeededOrganizations {
  pharmacyOrg: Organization;
  supplierOrg1: Organization;
  supplierOrg2: Organization;
  noSubOrg: Organization;
  /**
   * Extra suppliers exercising every discoveryScope x location combination.
   * Visibility expectations are documented per-supplier relative to
   * `pharmacyOrg` (Montreal, Quebec, Canada).
   */
  discoverySuppliers: Organization[];
}

export async function seedOrganizations(
  prisma: PrismaClient,
): Promise<SeededOrganizations> {
  console.log('🏢 Seeding organizations...');

  // Primary demo pharmacy. Its location (Montreal / Quebec / Canada) drives
  // which discovery-scoped suppliers below are visible to its users.
  const pharmacyOrg = await prisma.organization.create({
    data: {
      name: 'HealthCare Pharmacy',
      slug: 'healthcare-pharmacy',
      type: 'PHARMACY',
      status: 'ACTIVE',
      email: 'contact@healthcare-pharmacy.com',
      phone: '+1-555-0200',
      address: '456 Health Avenue',
      city: 'Montreal',
      municipality: 'Ville-Marie',
      state: 'Quebec',
      country: 'Canada',
      pinCode: 'H2Z 1A1',
      currency: 'CAD',
      taxId: 'TAX-PHARM-001',
      approvedAt: new Date(),
    },
  });

  const supplierOrg1 = await prisma.organization.create({
    data: {
      name: 'MedSupply Inc.',
      slug: 'medsupply-inc',
      type: 'SUPPLIER',
      status: 'ACTIVE',
      email: 'contact@medsupply.com',
      phone: '+1-555-0300',
      address: '789 Supply Road',
      city: 'Vancouver',
      municipality: 'Downtown',
      state: 'British Columbia',
      country: 'Canada',
      pinCode: 'V6B 1A1',
      currency: 'CAD',
      discoveryScope: 'CITY',
      taxId: 'TAX-SUPP-001',
      approvedAt: new Date(),
    },
  });

  const supplierOrg2 = await prisma.organization.create({
    data: {
      name: 'PharmaDistributors Ltd.',
      slug: 'pharmadistributors-ltd',
      type: 'SUPPLIER',
      status: 'ACTIVE',
      email: 'contact@pharmadist.com',
      phone: '+1-555-0400',
      address: '321 Distribution Blvd',
      city: 'Calgary',
      state: 'Alberta',
      country: 'Canada',
      pinCode: 'T2P 1J9',
      currency: 'CAD',
      discoveryScope: 'STATE',
      taxId: 'TAX-SUPP-002',
      approvedAt: new Date(),
    },
  });

  const noSubOrg = await prisma.organization.create({
    data: {
      name: 'EverGreen Pharmacy',
      slug: 'evergreen-pharmacy',
      type: 'PHARMACY',
      status: 'ACTIVE',
      email: 'contact@evergreen-pharmacy.com',
      phone: '+1-555-0500',
      address: '111 Green Lane',
      city: 'Toronto',
      state: 'Ontario',
      country: 'Canada',
      pinCode: 'M5V 2T6',
      currency: 'CAD',
      taxId: 'TAX-PHARM-002',
      approvedAt: new Date(),
    },
  });

  // ---------------------------------------------------------------------------
  // Discovery-scope demo suppliers
  //
  // Every branch of buildSupplierDiscoveryWhere() / isSupplierDiscoverable()
  // has a row here. Expected visibility for HealthCare Pharmacy
  // (Montreal / Quebec / Canada):
  //
  //   maple-global        ANYWHERE  United States    -> VISIBLE (opts in everywhere)
  //   montreal-medisupply CITY      Montreal, QC     -> VISIBLE (same city + country)
  //   quebec-pharmalog    STATE     Quebec City, QC  -> VISIBLE (same state + country)
  //   canadawide-pharma   COUNTRY   Halifax, NS      -> VISIBLE (same country)
  //   toronto-drughub     CITY      Toronto, ON      -> HIDDEN (different city)
  //   ontario-medexpress  STATE     Ottawa, ON       -> HIDDEN (different state)
  //   american-pharma     COUNTRY   Chicago, US      -> HIDDEN (different country)
  //   algiers-pharma      MUNICIPALITY Algiers, DZ   -> HIDDEN (different municipality + country)
  //   legacy-medimports   ANYWHERE  Vancouver, BC    -> HIDDEN (INACTIVE status)
  // ---------------------------------------------------------------------------
  const discoverySuppliers: Organization[] = [];

  // ANYWHERE — discoverable by every pharmacy regardless of location.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'Maple Global Distribution Inc.',
        slug: 'maple-global-distribution',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@mapleglobal.com',
        phone: '+1-212-555-0100',
        address: '500 Fifth Avenue, Suite 1200',
        city: 'New York',
        state: 'New York',
        country: 'United States',
        pinCode: '10111',
        taxId: 'TAX-SUPP-100',
        website: 'https://mapleglobal.example.com',
        currency: 'USD',
        discoveryScope: 'ANYWHERE',
        approvedAt: new Date(),
      },
    }),
  );

  // CITY — same city + country as the demo pharmacy -> visible.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'Montreal MediSupply Co.',
        slug: 'montreal-medisupply',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@montreal-medisupply.com',
        phone: '+1-514-555-0110',
        address: '88 Rue Saint-Paul Ouest',
        city: 'Montreal',
        municipality: 'Ville-Marie',
        state: 'Quebec',
        country: 'Canada',
        pinCode: 'H2Y 1Z6',
        taxId: 'TAX-SUPP-101',
        website: 'https://montreal-medisupply.example.com',
        currency: 'CAD',
        discoveryScope: 'CITY',
        approvedAt: new Date(),
      },
    }),
  );

  // STATE — same state + country (different city) -> visible.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'Quebec PharmaLog',
        slug: 'quebec-pharmalog',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@quebec-pharmalog.ca',
        phone: '+1-418-555-0120',
        address: '2250 Boulevard Wilfrid-Hamel',
        city: 'Quebec City',
        municipality: 'Les Rivières',
        state: 'Quebec',
        country: 'Canada',
        pinCode: 'G1P 3W5',
        taxId: 'TAX-SUPP-102',
        website: 'https://quebec-pharmalog.example.ca',
        currency: 'CAD',
        discoveryScope: 'STATE',
        approvedAt: new Date(),
      },
    }),
  );

  // COUNTRY — same country only (different province) -> visible.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'CanadaWide Pharmaceuticals',
        slug: 'canadawide-pharmaceuticals',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@canadawide-pharma.ca',
        phone: '+1-902-555-0130',
        address: '1801 Barrington Street',
        city: 'Halifax',
        state: 'Nova Scotia',
        country: 'Canada',
        pinCode: 'B3J 3K8',
        taxId: 'TAX-SUPP-103',
        website: 'https://canadawide-pharma.example.ca',
        currency: 'CAD',
        discoveryScope: 'COUNTRY',
        approvedAt: new Date(),
      },
    }),
  );

  // CITY — different city, same country -> hidden.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'Toronto DrugHub Ltd.',
        slug: 'toronto-drughub',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@toronto-drughub.ca',
        phone: '+1-416-555-0140',
        address: '2200 Yonge Street, Suite 900',
        city: 'Toronto',
        state: 'Ontario',
        country: 'Canada',
        pinCode: 'M4S 2C6',
        taxId: 'TAX-SUPP-104',
        website: 'https://toronto-drughub.example.ca',
        currency: 'CAD',
        discoveryScope: 'CITY',
        approvedAt: new Date(),
      },
    }),
  );

  // STATE — different state, same country -> hidden.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'Ontario MedExpress',
        slug: 'ontario-medexpress',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@ontario-medexpress.ca',
        phone: '+1-613-555-0150',
        address: '45 O’Connor Street, Suite 700',
        city: 'Ottawa',
        state: 'Ontario',
        country: 'Canada',
        pinCode: 'K1P 1A4',
        taxId: 'TAX-SUPP-105',
        website: 'https://ontario-medexpress.example.ca',
        currency: 'CAD',
        discoveryScope: 'STATE',
        approvedAt: new Date(),
      },
    }),
  );

  // COUNTRY — different country -> hidden even though scope is broad.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'American Pharma Direct',
        slug: 'american-pharma-direct',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@american-pharmadirect.com',
        phone: '+1-312-555-0160',
        address: '233 S Wacker Drive, Suite 4100',
        city: 'Chicago',
        municipality: 'Loop',
        state: 'Illinois',
        country: 'United States',
        pinCode: '60606',
        taxId: 'TAX-SUPP-106',
        website: 'https://american-pharmadirect.example.com',
        currency: 'USD',
        discoveryScope: 'COUNTRY',
        approvedAt: new Date(),
      },
    }),
  );

  // Algeria — municipality-level location (Dely Ibrahim is a business
  // district/commune of Algiers; spelled "Dely Ibrahim" in the geo dataset).
  // MUNICIPALITY scope: visible only to pharmacies sharing its municipality
  // (Dely Ibrahim) + country — hidden from the Canadian demo pharmacy.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'Algiers Pharma Central',
        slug: 'algiers-pharma-central',
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: 'contact@algiers-pharmacentral.dz',
        phone: '+213-21-555-0180',
        address: 'Rue des Frères Bouadou, Bir Mourad Raïs',
        city: 'Algiers',
        municipality: 'Dely Ibrahim',
        state: 'Algiers Province',
        country: 'Algeria',
        pinCode: '16000',
        taxId: 'TAX-SUPP-108',
        currency: 'DZD',
        discoveryScope: 'MUNICIPALITY',
        approvedAt: new Date(),
      },
    }),
  );

  // ANYWHERE but INACTIVE — status filter wins over discovery opt-in -> hidden.
  discoverySuppliers.push(
    await prisma.organization.create({
      data: {
        name: 'Legacy MedImports',
        slug: 'legacy-medimports',
        type: 'SUPPLIER',
        status: 'INACTIVE',
        email: 'contact@legacy-medimports.com',
        phone: '+1-604-555-0170',
        address: '1055 West Georgia Street',
        city: 'Vancouver',
        state: 'British Columbia',
        country: 'Canada',
        pinCode: 'V6E 3P3',
        taxId: 'TAX-SUPP-107',
        currency: 'CAD',
        discoveryScope: 'ANYWHERE',
        approvedAt: new Date(),
      },
    }),
  );

  console.log(
    `   ✅ ${4 + discoverySuppliers.length} organizations created ` +
      `(2 pharmacies, ${2 + discoverySuppliers.length} suppliers incl. ${discoverySuppliers.length} discovery-scope cases)`,
  );
  return { pharmacyOrg, supplierOrg1, supplierOrg2, noSubOrg, discoverySuppliers };
}
