/**
 * prisma/seed/supplier-stats.seed.ts
 * Seeds realistic supplier stats reflecting the seeded procurement activity.
 */
import type { PrismaClient, Organization } from '../../src/prisma/generated/client.js';

interface SeedSupplierStatsInput {
  supplierOrg1: Organization;
  supplierOrg2: Organization;
}

export async function seedSupplierStats(
  prisma: PrismaClient,
  { supplierOrg1, supplierOrg2 }: SeedSupplierStatsInput,
): Promise<void> {
  console.log('📊 Seeding supplier stats...');

  // MedSupply Inc. — strong performer
  await prisma.supplierStats.upsert({
    where: { organizationId: supplierOrg1.id },
    update: {},
    create: {
      organizationId: supplierOrg1.id,
      totalRequestsReceived: 12,
      totalQuotationsSubmitted: 10,
      responseRate: 83.33,
      avgResponseTimeHours: 18.5,
      avgPriceDeltaPercent: -2.5,
      timesLowestPrice: 4,
      fulfillmentSuccessRate: 95.0,
      partialFulfillmentCount: 0,
      overallScore: 88.5,
      rank: 1,
    },
  });

  // PharmaDistributors Ltd. — average performer
  await prisma.supplierStats.upsert({
    where: { organizationId: supplierOrg2.id },
    update: {},
    create: {
      organizationId: supplierOrg2.id,
      totalRequestsReceived: 10,
      totalQuotationsSubmitted: 6,
      responseRate: 60.0,
      avgResponseTimeHours: 36.0,
      avgPriceDeltaPercent: 1.8,
      timesLowestPrice: 1,
      fulfillmentSuccessRate: 72.0,
      partialFulfillmentCount: 2,
      overallScore: 62.0,
      rank: 2,
    },
  });

  console.log('   ✅ 2 supplier stats records created with realistic data');
}
