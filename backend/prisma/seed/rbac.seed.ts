import type { PrismaClient } from '../../src/prisma/generated/client.js';

export async function seedRbac(prisma: PrismaClient) {
  console.log('🔐 Seeding RBAC...');

  const platformOwner = await prisma.role.upsert({
    where: { name: 'platform_owner' },
    update: { scope: 'PLATFORM', description: 'Full platform access' },
    create: { name: 'platform_owner', scope: 'PLATFORM', description: 'Full platform access' },
  });

  const platformAdmin = await prisma.role.upsert({
    where: { name: 'platform_admin' },
    update: { scope: 'PLATFORM', description: 'Platform administration' },
    create: { name: 'platform_admin', scope: 'PLATFORM', description: 'Platform administration' },
  });

  const orgOwner = await prisma.role.upsert({
    where: { name: 'organization_owner' },
    update: { scope: 'ORGANIZATION', description: 'Organization owner (admin + owner privileges)' },
    create: { name: 'organization_owner', scope: 'ORGANIZATION', description: 'Organization owner (admin + owner privileges)' },
  });

  const orgAdmin = await prisma.role.upsert({
    where: { name: 'organization_admin' },
    update: { scope: 'ORGANIZATION', description: 'Organization administration' },
    create: { name: 'organization_admin', scope: 'ORGANIZATION', description: 'Organization administration' },
  });

  const orgMember = await prisma.role.upsert({
    where: { name: 'organization_member' },
    update: { scope: 'ORGANIZATION', description: 'Basic organization member' },
    create: { name: 'organization_member', scope: 'ORGANIZATION', description: 'Basic organization member' },
  });

  const permissions = [
    { key: 'organizations.read', description: 'View organizations' },
    { key: 'organizations.create', description: 'Create organizations' },
    { key: 'organizations.update', description: 'Update organizations' },
    { key: 'organizations.delete', description: 'Delete organizations' },
    { key: 'users.read', description: 'View users' },
    { key: 'users.create', description: 'Create users' },
    { key: 'users.update', description: 'Update users' },
    { key: 'users.delete', description: 'Delete users' },
    { key: 'settings.read', description: 'View settings' },
    { key: 'settings.update', description: 'Update settings' },
    { key: 'products.read', description: 'View products' },
    { key: 'products.create', description: 'Create products' },
    { key: 'orders.read', description: 'View orders' },
    { key: 'orders.create', description: 'Create orders' },
    { key: 'orders.update', description: 'Update orders' },
    { key: 'rfq.read', description: 'View RFQs' },
    { key: 'rfq.create', description: 'Create RFQs' },
    { key: 'rfq.update', description: 'Update / send / cancel / close RFQs' },
    { key: 'rfq.respond', description: 'Respond to RFQ invitations (suppliers)' },
    { key: 'quotation.read', description: 'View quotations' },
    { key: 'quotation.create', description: 'Submit / revise quotations (suppliers)' },
    { key: 'award.create', description: 'Create award allocations (pharmacies)' },
    { key: 'award.read', description: 'View award allocations' },
    { key: 'award.outcome', description: 'Record procurement outcomes (pharmacies)' },
    { key: 'reports.read', description: 'View reports' },
    { key: 'roles.read', description: 'View roles' },
    { key: 'roles.update', description: 'Update roles' },
    { key: 'notification.read', description: 'View own notifications' },
    { key: 'notification.update', description: 'Mark own notifications as read' },
    { key: 'activity.read', description: 'View the organization activity feed' },
    { key: 'catalog.create', description: 'Create catalog imports' },
    { key: 'catalog.read', description: 'View catalog imports' },
    { key: 'catalog.update', description: 'Update / confirm catalog imports' },
    { key: 'classification.read', description: 'View classification instructions' },
    { key: 'classification.update', description: 'Update classification instructions' },
    { key: 'billing.read', description: 'View billing configuration (providers, plans, prices, features, trials)' },
    { key: 'billing.update', description: 'Modify billing configuration' },
    { key: 'billing.subscription.read', description: 'View the organization subscription and available plans' },
    { key: 'billing.subscription.create', description: 'Start an organization subscription (create checkout)' },
    { key: 'billing.subscription.update', description: 'Change the organization plan or resume a subscription' },
    { key: 'billing.subscription.cancel', description: 'Cancel the organization subscription' },
    { key: 'subscriptions.read', description: 'View all subscriptions across the platform' },
    { key: 'subscriptions.manage', description: 'Manage subscriptions across the platform (grant, cancel, pause, resume, change plan, renew, reset usage, sync with provider)' },
    { key: 'verification.read', description: 'View organization verification status' },
    { key: 'verification.update', description: 'Submit verification and upload documents' },
    { key: 'verification.manage', description: 'Review verifications and configure the verification policy (platform)' },
  ];

  const createdPerms: Record<string, string> = {};
  for (const p of permissions) {
    const perm = await prisma.permission.upsert({
      where: { key: p.key },
      update: { description: p.description },
      create: { key: p.key, description: p.description },
    });
    createdPerms[p.key] = perm.id;
  }

  const assign = async (roleId: string, ...keys: string[]) => {
    for (const key of keys) {
      const permissionId = createdPerms[key];
      const existing = await prisma.rolePermission.findFirst({
        where: { roleId, permissionId },
      });
      if (!existing) {
        await prisma.rolePermission.create({
          data: { roleId, permissionId },
        });
      }
    }
  };

  await assign(platformOwner.id,
    'organizations.read', 'organizations.create', 'organizations.update', 'organizations.delete',
    'users.read', 'users.create', 'users.update', 'users.delete',
    'settings.read', 'settings.update',
    'products.read', 'products.create', 'orders.read', 'orders.create', 'orders.update',
    'rfq.read',
    'quotation.read',
    'award.read',
    'reports.read', 'roles.read', 'roles.update',
    'notification.read', 'notification.update',
    'activity.read',
    'catalog.read',
    'classification.read', 'classification.update',
    'billing.read', 'billing.update',
    'subscriptions.read', 'subscriptions.manage',
    'verification.manage',
  );

  await assign(platformAdmin.id,
    'organizations.read', 'organizations.create', 'organizations.update',
    'users.read', 'users.create', 'users.update',
    'settings.read', 'settings.update',
    'products.read', 'orders.read',
    'rfq.read',
    'quotation.read',
    'award.read',
    'reports.read', 'roles.read',
    'notification.read', 'notification.update',
    'activity.read',
    'catalog.read',
    'classification.read', 'classification.update',
    'billing.read', 'billing.update',
    'subscriptions.read', 'subscriptions.manage',
    'verification.manage',
  );

  await assign(orgOwner.id,
    'users.read', 'users.create', 'users.update', 'users.delete',
    'products.read', 'products.create',
    'orders.read', 'orders.create', 'orders.update',
    'rfq.read', 'rfq.create', 'rfq.update', 'rfq.respond',
    'quotation.read', 'quotation.create',
    'award.create', 'award.read', 'award.outcome',
    'settings.read', 'settings.update',
    'reports.read',
    'roles.read',
    'notification.read', 'notification.update',
    'activity.read',
    'catalog.create', 'catalog.read', 'catalog.update',
    'billing.subscription.read', 'billing.subscription.create', 'billing.subscription.update', 'billing.subscription.cancel',
    'verification.read', 'verification.update',
  );

  await assign(orgAdmin.id,
    'users.read', 'users.create', 'users.update', 'users.delete',
    'products.read', 'products.create',
    'orders.read', 'orders.create', 'orders.update',
    'rfq.read', 'rfq.create', 'rfq.update', 'rfq.respond',
    'quotation.read', 'quotation.create',
    'award.create', 'award.read', 'award.outcome',
    'settings.read', 'settings.update',
    'reports.read',
    'roles.read',
    'notification.read', 'notification.update',
    'activity.read',
    'catalog.create', 'catalog.read', 'catalog.update',
    'billing.subscription.read', 'billing.subscription.create', 'billing.subscription.update', 'billing.subscription.cancel',
    'verification.read', 'verification.update',
  );

  await assign(orgMember.id,
    'users.read',
    'products.read',
    'orders.read', 'orders.create',
    'rfq.read', 'rfq.respond',
    'quotation.read',
    'award.read',
    'notification.read', 'notification.update',
    'activity.read',
    'catalog.read',
    'billing.subscription.read',
    'verification.read', 'verification.update',
  );

  console.log('   ✅ 5 roles, 41 permissions, role-permissions assigned');
  return { platformOwner, platformAdmin, orgOwner, orgAdmin, orgMember, createdPerms };
}
