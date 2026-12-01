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

async function main() {
  const orgs = await prisma.organization.findMany({ select: { id: true, slug: true, name: true } });
  const toDelete = orgs.filter(o => !keepSlugs.includes(o.slug));
  console.log(`Total orgs: ${orgs.length}, keep: ${keepSlugs.length}, toDelete: ${toDelete.length}`);
  console.log(toDelete.slice(0,3));
  if (toDelete.length === 0) { console.log('nothing to delete'); return; }
  const testOrg = toDelete[0];
  console.log('Testing delete for', testOrg);
  
  // Null ownerId etc for this org and any orgs that reference it
  await prisma.organization.updateMany({ where: { id: testOrg.id }, data: { ownerId: null, contactUserId: null, referredByOrgId: null } });
  await prisma.organization.updateMany({ where: { referredByOrgId: testOrg.id }, data: { referredByOrgId: null } });
  
  try {
    // Try to delete org directly - rely on cascade
    const res = await prisma.organization.delete({ where: { id: testOrg.id } });
    console.log('Delete succeeded', res.id);
    // Check if users for this org were cascade deleted
    const remainingUsers = await prisma.user.count({ where: { organizationId: testOrg.id } });
    console.log('Remaining users for deleted org:', remainingUsers);
  } catch (e:any) {
    console.error('Delete failed', e.message, e.code, e.meta);
    // Try manual leaf deletes
    console.error('Trying to see blocking tables...');
  } finally {
    await prisma.$disconnect();
  }
}
main();
