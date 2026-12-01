import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env.prod') });
import { PrismaClient } from '../src/prisma/generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

const keepSlugs = [
  'healthcare-pharmacy',
  'medsupply-inc',
  'pharmadistributors-ltd',
  'evergreen-pharmacy',
  'maple-global-distribution',
  'montreal-medisupply',
  'quebec-pharmalog',
  'canadawide-pharmaceuticals',
  'toronto-drughub',
  'ontario-medexpress',
  'american-pharma-direct',
  'algiers-pharma-central',
  'legacy-medimports',
];

async function main(){
  const orgs = await prisma.organization.findMany({ select: { id:true, slug:true }});
  const keepIds = orgs.filter(o=>keepSlugs.includes(o.slug)).map(o=>o.id);
  const toDeleteIds = orgs.filter(o=>!keepSlugs.includes(o.slug)).map(o=>o.id);
  console.log('keepIds', keepIds.length, 'toDelete', toDeleteIds.length);
  const rfqs = await prisma.rfq.groupBy({ by: ['organizationId'], _count: { id:true } });
  // Filter to toDelete orgs
  const toDeleteRfqCounts = rfqs.filter(r=> toDeleteIds.includes(r.organizationId));
  console.log('RFQs in toDelete orgs:', toDeleteRfqCounts);
  const keepRfqCounts = rfqs.filter(r=> keepIds.includes(r.organizationId));
  console.log('RFQs in keep orgs:', keepRfqCounts);
  const extraUsers = await prisma.user.findMany({ where: { email: { notIn: ['owner@healthcare-pharmacy.com','staff@healthcare-pharmacy.com','owner@medsupply.com','owner@pharmadist.com','owner@evergreen-pharmacy.com','admin@pharmaproc.com','support@xupyter.in','owner@pharmaproc.com'] }, userType: 'ORGANIZATION' }, select: { email:true, organizationId:true } });
  console.log('extra org users not in keep list:', extraUsers.length, extraUsers.slice(0,5));
  const keepOrgUsers = await prisma.user.findMany({ where: { organizationId: { in: keepIds } }, select: { email:true, organizationId:true } });
  console.log('users in keep orgs:', keepOrgUsers);
  await prisma.$disconnect();
}
main();
