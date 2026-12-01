import * as bcrypt from 'bcrypt';
import type { PrismaClient } from '../../src/prisma/generated/client.js';

/**
 * Seeds essential platform users (admin + support)
 * Used in both production and development environments
 */
export async function seedPlatformUsers(
  prisma: PrismaClient,
  roles: {
    platformOwner: { id: string };
    platformAdmin: { id: string };
  },
) {
  console.log('  → Seeding platform users...');

  const defaultHash = await bcrypt.hash('Admin@12345', 12);

  // Platform admin
  await prisma.user.upsert({
    where: { email: 'admin@pharmaproc.com' },
    update: {},
    create: {
      email: 'admin@pharmaproc.com',
      passwordHash: defaultHash,
      firstName: 'Platform',
      lastName: 'Admin',
      userType: 'PLATFORM',
      roleId: roles.platformAdmin.id,
      emailVerified: true,
      isActive: true,
    },
  });

  // Platform support
  await prisma.user.upsert({
    where: { email: 'support@xupyter.in' },
    update: {},
    create: {
      email: 'support@xupyter.in',
      passwordHash: defaultHash,
      firstName: 'Xupyter',
      lastName: 'Support',
      userType: 'PLATFORM',
      roleId: roles.platformAdmin.id,
      emailVerified: true,
      isActive: true,
    },
  });

  // Platform owner (dev only would be better, but keeping for now)
  await prisma.user.upsert({
    where: { email: 'owner@pharmaproc.com' },
    update: {},
    create: {
      email: 'owner@pharmaproc.com',
      passwordHash: defaultHash,
      firstName: 'Platform',
      lastName: 'Owner',
      userType: 'PLATFORM',
      roleId: roles.platformOwner.id,
      emailVerified: true,
      isActive: true,
    },
  });

  console.log('  ✓ Platform users created');
}
