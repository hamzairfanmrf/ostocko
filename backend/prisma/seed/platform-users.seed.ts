import * as bcrypt from 'bcrypt';
import type { PrismaClient } from '../../src/prisma/generated/client.js';

/**
 * Seeds essential platform users (admin + support)
 * Used in both production and development environments
 */
const MIN_ADMIN_PASSWORD_LENGTH = 12;

/**
 * Seeds platform users.
 *
 * - development: three demo platform accounts with the shared demo password.
 * - production: NO default credentials. A single platform owner is created
 *   only when SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are provided (and the
 *   password is at least 12 characters). Existing accounts are never touched.
 */
export async function seedPlatformUsers(
  prisma: PrismaClient,
  roles: {
    platformOwner: { id: string };
    platformAdmin: { id: string };
  },
  mode: 'production' | 'development' = 'development',
) {
  console.log('  → Seeding platform users...');

  if (mode === 'production') {
    const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.SEED_ADMIN_PASSWORD ?? '';
    if (!email || !password) {
      console.log(
        '  ⚠ SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set — no platform admin created',
      );
      return;
    }
    if (
      password.length < MIN_ADMIN_PASSWORD_LENGTH ||
      password === 'Admin@12345'
    ) {
      throw new Error(
        `SEED_ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters and not a known default`,
      );
    }
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        passwordHash: await bcrypt.hash(password, 12),
        firstName: 'Platform',
        lastName: 'Owner',
        userType: 'PLATFORM',
        roleId: roles.platformOwner.id,
        emailVerified: true,
        isActive: true,
      },
    });
    console.log(`  ✓ Platform owner ensured: ${email}`);
    return;
  }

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
