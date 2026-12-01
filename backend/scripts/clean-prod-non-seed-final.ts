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
  const allOrgs = await prisma.organization.findMany({ select: { id:true, slug:true, name:true }});
  const toDelete = allOrgs.filter(o=> !keepSlugs.includes(o.slug));
  console.log(`Found ${toDelete.length} orgs to delete (keep ${keepSlugs.length})`);
  if(toDelete.length===0){ console.log('Nothing to do'); await prisma.$disconnect(); return; }
  console.log(toDelete.map(o=> `${o.slug} (${o.id})`).join('\n'));

  const ids = toDelete.map(o=>o.id);

  // Break circular FKs
  console.log('Nulling ownerId/contactUserId/referredByOrgId for toDelete orgs...');
  await prisma.organization.updateMany({ where: { id: { in: ids } }, data: { ownerId: null, contactUserId: null, referredByOrgId: null } });
  await prisma.organization.updateMany({ where: { referredByOrgId: { in: ids } }, data: { referredByOrgId: null } });
  // Also null any user-owned org references that point to toDelete users? Owner is already nulled.

  // Also null catalog/supplier etc that might reference? Those are cascade, not needed.

  console.log('Deleting organizations with cascade...');
  // Delete one by one to get precise errors
  let deleted = 0;
  let failed: any[] = [];
  for(const org of toDelete){
    try{
      await prisma.organization.delete({ where: { id: org.id } });
      console.log(`✓ Deleted ${org.slug}`);
      deleted++;
    }catch(e:any){
      console.error(`✗ Failed ${org.slug}:`, e.message, e.code, JSON.stringify(e.meta||{}).slice(0,500));
      failed.push({org, error: e.message});
    }
  }
  console.log(`Done: deleted ${deleted}/${toDelete.length}, failed ${failed.length}`);
  if(failed.length>0){
    console.log('Failed list:', failed);
  }

  // Verify remaining counts
  const remainingOrgs = await prisma.organization.count();
  const remainingUsers = await prisma.user.count({ where: { organizationId: { not: null } } });
  const remainingRfqs = await prisma.rfq.count();
  const remainingQuotations = await prisma.quotation.count();
  const remainingPOs = await prisma.purchaseOrder.count();
  const remainingExternalSuppliers = await prisma.externalSupplier.count();
  console.log('Remaining:', { remainingOrgs, remainingUsers, remainingRfqs, remainingQuotations, remainingPOs, remainingExternalSuppliers });

  // Check for orphaned users not in keep list but still present (should be 0)
  const keepUserEmails = [
    'owner@healthcare-pharmacy.com',
    'staff@healthcare-pharmacy.com',
    'owner@medsupply.com',
    'owner@pharmadist.com',
    'owner@evergreen-pharmacy.com',
    'admin@pharmaproc.com',
    'support@xupyter.in',
    'owner@pharmaproc.com',
  ];
  const orphanUsers = await prisma.user.findMany({ where: { email: { notIn: keepUserEmails }, userType: 'ORGANIZATION' }, select: { email:true, organizationId:true }});
  console.log('Orphan ORGANIZATION users not in keep list (should be 0):', orphanUsers.length, orphanUsers);

  await prisma.$disconnect();
}
main().catch(e=>{ console.error(e); process.exit(1); });
