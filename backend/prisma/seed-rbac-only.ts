/**
 * prisma/seed-rbac-only.ts
 * Non-destructive: adds/updates roles, permissions and role-permissions only.
 * Safe to run at any time against an existing database — unlike `pnpm db:seed`
 * (dev), this never deletes application data. Run with:
 *
 *   npx tsx prisma/seed-rbac-only.ts
 */
import { prisma } from './seed/client.js';
import { seedRbac } from './seed/rbac.seed.js';

async function main() {
  console.log('\nSeeding RBAC (roles + permissions) only...\n');
  const roles = await seedRbac(prisma);
  console.log('\n✅ RBAC seed completed!');
  console.log('- platform_owner: id', roles.platformOwner.id);
  console.log('- platform_admin: id', roles.platformAdmin.id);
  console.log('- organization_admin: id', roles.orgAdmin.id);
  console.log('- organization_member: id', roles.orgMember.id);
}

main()
  .catch((e) => {
    console.error('\n❌ RBAC seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());