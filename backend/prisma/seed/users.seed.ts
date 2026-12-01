import * as bcrypt from 'bcrypt';
import type { PrismaClient, User, Organization, Role } from '../../src/prisma/generated/client.js';

export interface SeededUsers {
  pharmacyOwner: User;
  pharmacyStaff: User;
  supplierOwner1: User;
  supplierOwner2: User;
  noSubOwner: User;
}

interface SeedUsersInput {
  pharmacyOrg: Organization;
  supplierOrg1: Organization;
  supplierOrg2: Organization;
  noSubOrg: Organization;
  orgAdmin: Role;
  orgMember: Role;
}

export async function seedUsers(
  prisma: PrismaClient,
  { pharmacyOrg, supplierOrg1, supplierOrg2, noSubOrg, orgAdmin, orgMember }: SeedUsersInput,
): Promise<SeededUsers> {
  console.log('  Seeding users...');

  const defaultHash = await bcrypt.hash('Admin@12345', 12);

  const pharmacyOwner = await prisma.user.create({
    data: {
      email: 'owner@healthcare-pharmacy.com',
      passwordHash: defaultHash,
      firstName: 'John',
      lastName: 'Pharmacy',
      userType: 'ORGANIZATION',
      roleId: orgAdmin.id,
      emailVerified: true,
      isActive: true,
      organizationId: pharmacyOrg.id,
    },
  });

  const pharmacyStaff = await prisma.user.create({
    data: {
      email: 'staff@healthcare-pharmacy.com',
      passwordHash: defaultHash,
      firstName: 'Jane',
      lastName: 'Staff',
      userType: 'ORGANIZATION',
      roleId: orgMember.id,
      emailVerified: true,
      isActive: true,
      organizationId: pharmacyOrg.id,
    },
  });

  const supplierOwner1 = await prisma.user.create({
    data: {
      email: 'owner@medsupply.com',
      passwordHash: defaultHash,
      firstName: 'Mike',
      lastName: 'Supplier',
      userType: 'ORGANIZATION',
      roleId: orgAdmin.id,
      emailVerified: true,
      isActive: true,
      organizationId: supplierOrg1.id,
    },
  });

  const supplierOwner2 = await prisma.user.create({
    data: {
      email: 'owner@pharmadist.com',
      passwordHash: defaultHash,
      firstName: 'Sarah',
      lastName: 'Distributor',
      userType: 'ORGANIZATION',
      roleId: orgAdmin.id,
      emailVerified: true,
      isActive: true,
      organizationId: supplierOrg2.id,
    },
  });

  await prisma.organization.update({
    where: { id: pharmacyOrg.id },
    data: { ownerId: pharmacyOwner.id },
  });

  await prisma.organization.update({
    where: { id: supplierOrg1.id },
    data: { ownerId: supplierOwner1.id },
  });

  await prisma.organization.update({
    where: { id: supplierOrg2.id },
    data: { ownerId: supplierOwner2.id },
  });

  const noSubOwner = await prisma.user.create({
    data: {
      email: 'owner@evergreen-pharmacy.com',
      passwordHash: defaultHash,
      firstName: 'Emma',
      lastName: 'Green',
      userType: 'ORGANIZATION',
      roleId: orgAdmin.id,
      emailVerified: true,
      isActive: true,
      organizationId: noSubOrg.id,
    },
  });

  await prisma.organization.update({
    where: { id: noSubOrg.id },
    data: { ownerId: noSubOwner.id },
  });

  console.log('   ✅ 5 users created');
  return { pharmacyOwner, pharmacyStaff, supplierOwner1, supplierOwner2, noSubOwner };
}
