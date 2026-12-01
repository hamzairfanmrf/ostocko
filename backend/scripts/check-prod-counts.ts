import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env.prod') });

import { PrismaClient } from '../src/prisma/generated/client';
import { PrismaPg } from '@prisma/adapter-pg';

const databaseUrl = process.env.DATABASE_URL!;
if (!databaseUrl) throw new Error('DATABASE_URL missing');

const adapter = new PrismaPg({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Using DB:', databaseUrl.replace(/:[^:@]+@/, ':****@').slice(0, 80));
  const orgCount = await prisma.organization.count();
  const userCount = await prisma.user.count({ where: { organizationId: { not: null } } });
  const platformUserCount = await prisma.user.count({ where: { userType: 'PLATFORM' as any } });
  const orgUserCount = await prisma.user.count({ where: { userType: 'ORGANIZATION' as any } });
  const rfqCount = await prisma.rfq.count();
  const quotationCount = await prisma.quotation.count();
  const poCount = await prisma.purchaseOrder.count();
  const externalSupplierCount = await prisma.externalSupplier.count().catch(()=>0);
  
  console.log(JSON.stringify({
    organizations: orgCount,
    usersWithOrg: userCount,
    platformUsers: platformUserCount,
    orgUsers: orgUserCount,
    rfqs: rfqCount,
    quotations: quotationCount,
    purchaseOrders: poCount,
    externalSuppliers: externalSupplierCount,
  }, null, 2));
  
  // List orgs sample
  const orgs = await prisma.organization.findMany({ take: 5, select: { id: true, name: true, email: true, type: true } });
  console.log('Sample orgs:', orgs);
  
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
