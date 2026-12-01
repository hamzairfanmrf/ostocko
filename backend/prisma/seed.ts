import { prisma } from './seed/client.js';
import { seedRbac } from './seed/rbac.seed.js';
import { seedOrganizations } from './seed/organizations.seed.js';
import { seedUsers } from './seed/users.seed.js';
import { seedSupplierStats } from './seed/supplier-stats.seed.js';
import { seedRfq } from './seed/rfq.seed.js';
import { seedQuotations } from './seed/quotation.seed.js';
import { seedUrgentOrders } from './seed/urgent.seed.js';
import { seedAwards } from './seed/award.seed.js';
import { seedPurchaseOrders } from './seed/purchase-order.seed.js';
import { seedCatalogImports } from './seed/catalog-import.seed.js';
import { seedSupplierCatalogs } from './seed/supplier-catalog.seed.js';
import { seedExternalSuppliers } from './seed/external-suppliers.seed.js';
import { seedNotifications } from './seed/notification.seed.js';
import { seedActivities } from './seed/activity.seed.js';
import { seedPlatformUsers } from './seed/platform-users.seed.js';
import { seedPlatformSettings } from './seed/platform-settings.seed.js';
import { seedWorkspaceData } from './seed/workspace.seed.js';
import { seedBilling } from './seed/billing.seed.js';
import { seedSubscriptions } from './seed/subscriptions.seed.js';
import { seedVerification } from './seed/verification.seed.js';

async function seedProduction() {
  console.log('📦 Production mode: Seeding essential data only...\n');

  // Platform settings
  await seedPlatformSettings(prisma);

  // RBAC (needed for user roles)
  const roles = await seedRbac(prisma);

  // Platform owner from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD only —
  // never default credentials in production.
  await seedPlatformUsers(prisma, roles, 'production');

  // Billing foundation (provider + feature registry)
  await seedBilling(prisma);

  console.log('\n✅ Production seed completed!\n');
  console.log('Summary:');
  console.log('- Platform settings initialized');
  console.log('- Roles: 4 (platform_owner, platform_admin, organization_admin, organization_member)');
  console.log('- Platform owner: from SEED_ADMIN_EMAIL (no default credentials in production)');
  console.log('- AI prompts: see prisma/seed/prompts/*.md for reference\n');
}

async function seedDevelopment() {
  console.log('🔧 Development mode: Seeding full demo data...\n');

  // Clean existing data in development
  console.log('  → Cleaning existing data...');
  // Leaf nodes / children first, then parents.  The organization↔user
  // circular FK (organization.ownerId → user) is broken by clearing ownerId
  // before deleting users so the seed is safe regardless of FK on-delete mode.
  await prisma.rolePermission.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.activity.deleteMany();
  await prisma.organizationVerificationDocument.deleteMany();
  await prisma.organizationVerification.deleteMany();
  await prisma.organizationVerificationDocumentRequirement.deleteMany();
  await prisma.rfqCatalogMappingItem.deleteMany();
  await prisma.catalogProduct.deleteMany();
  await prisma.catalog.deleteMany();
  await prisma.externalSupplierInvitation.deleteMany();
  await prisma.externalSupplier.deleteMany();
  await prisma.supplierStats.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.awardAllocation.deleteMany();
  await prisma.quotationItem.deleteMany();
  await prisma.quotation.deleteMany();
  await prisma.rfqItem.deleteMany();
  await prisma.rfq.deleteMany();
  await prisma.userInvite.deleteMany();
  // Supplier catalogs/products before organization
  await prisma.supplierProduct.deleteMany();
  await prisma.supplierCatalog.deleteMany();
  // Billing foundation (FK order: children first - keep Plan deletions last)
  await prisma.subscriptionHistory.deleteMany();
  await prisma.subscriptionScheduledChange.deleteMany();
  await prisma.subscriptionUsageReset.deleteMany();
  await prisma.organizationSubscriptionIntent.deleteMany();
  await prisma.organizationSubscription.deleteMany();
  await prisma.billingCustomer.deleteMany();
  await prisma.planPriceHistory.deleteMany();
  await prisma.billingProviderEvent.deleteMany();
  await prisma.planTrial.deleteMany();
  await prisma.planFeature.deleteMany();
  await prisma.planPrice.deleteMany();
  // PlanProvider links Plan <-> BillingProvider
  await prisma.planProvider.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.feature.deleteMany();
  await prisma.billingProvider.deleteMany();
  // Break the circular FK before deleting users
  await prisma.organization.updateMany({ data: { ownerId: null } });
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.role.deleteMany();
  await prisma.permission.deleteMany();
  await prisma.platformSettings.deleteMany();
  console.log('  ✓ Done\n');

  // Seed platform settings first
  await seedPlatformSettings(prisma);

  // Seed all data
  const roles = await seedRbac(prisma);
  const { pharmacyOrg, supplierOrg1, supplierOrg2, noSubOrg } = await seedOrganizations(prisma);

  const { pharmacyOwner, pharmacyStaff, supplierOwner1, supplierOwner2, noSubOwner } = await seedUsers(prisma, {
    pharmacyOrg,
    supplierOrg1,
    supplierOrg2,
    noSubOrg,
    orgAdmin: roles.orgAdmin,
    orgMember: roles.orgMember,
  });

  // Platform users
  await seedPlatformUsers(prisma, roles);

  // Billing foundation (provider + feature registry + example plans)
  await seedBilling(prisma, { development: true });

  // Organization subscriptions covering every state the app reads.
  await seedSubscriptions(prisma, { pharmacyOrg, supplierOrg1, supplierOrg2, orgAdmin: roles.orgAdmin });

  // Organization verification — policy + one scenario org per verification state.
  await seedVerification(prisma, {
    pharmacyOrg,
    supplierOrg1,
    supplierOrg2,
    noSubOrg,
    orgAdmin: roles.orgAdmin,
  });

  // External suppliers for the pharmacy
  await seedExternalSuppliers(prisma, { pharmacyOrg });

  // Supplier and RFQ data
  await seedSupplierStats(prisma, { supplierOrg1, supplierOrg2 });

  // Platform supplier catalogs/products (supplier-owned)
  await seedSupplierCatalogs(prisma, {
    supplierOrg1,
    supplierOrg2,
    supplierOwner1,
    supplierOwner2,
  });

  // Catalog imports linked to the external suppliers
  await seedCatalogImports(prisma, { pharmacyOrg }, { pharmacyOwner });
  await seedRfq(prisma, {
    pharmacyOrg,
    pharmacyOwner,
    supplierOrg1,
    supplierOrg2,
  });

  // Quotations layered on top of the RFQs (Phase 2.2).
  await seedQuotations(prisma);

  // Urgent (emergency) orders — every workflow/cap/revision case.
  await seedUrgentOrders(prisma, {
    pharmacyOrg,
    pharmacyOwner,
    supplierOrg1,
    supplierOwner1,
    supplierOrg2,
    supplierOwner2,
  });

  // Workspace demo data — rich RFQ with 10 items + 5 suppliers for visualization.
  await seedWorkspaceData(prisma, {
    pharmacyOrg,
    pharmacyOwner,
    supplierOrg1,
    supplierOrg2,
  });

  // Award allocations layered on top of the quotations (Phase 2.2).
  await seedAwards(prisma);

  // Purchase Orders generated based on awards
  await seedPurchaseOrders(prisma);

  // In-app notifications for the seeded data (Phase 2.3).
  await seedNotifications(prisma, {
    pharmacyOrg,
    pharmacyOwner,
    pharmacyStaff,
    supplierOrg1,
    supplierOwner1,
    supplierOrg2,
    supplierOwner2,
  });

  // Activity feed for the seeded data (dashboard + /activities).
  await seedActivities(prisma, {
    pharmacyOrg,
    pharmacyOwner,
    pharmacyStaff,
    supplierOrg1,
    supplierOwner1,
    supplierOrg2,
    supplierOwner2,
  });

  console.log('\n✅ Development seed completed!\n');
  console.log('Summary:');
  console.log('- Platform settings initialized');
  console.log('- Roles: platform_owner, platform_admin, organization_admin, organization_member');
   console.log('- Organizations: 2 pharmacies, 11 suppliers (9 discovery-scope cases)');
  console.log('- Users: 9 (3 platform, 2 pharmacy, 2 supplier, 1 demo, 1 evergreen)');
  console.log('- External suppliers: 5 (1 inactive)');
  console.log('- Catalog imports: 6 (PENDING, OCR_PROCESSING, CLASSIFYING, REVIEW_REQUIRED, COMPLETED, FAILED)');
  console.log('- Supplier catalogs: 5 (COMPLETED×2, REVIEW_REQUIRED, PENDING, FAILED) + 14 supplier products (6+2 standalone each org, incl. inactive/hidden Cases)');
  console.log('- Supplier stats: 2 (realistic scores)');
  console.log('- Platform admin: admin@pharmaproc.com / Admin@12345');
  console.log('- Support: support@xupyter.in / Admin@12345');
  console.log('- Org user: owner@healthcare-pharmacy.com / Admin@12345');
  console.log('- AI prompts: see prisma/seed/prompts/*.md for reference');
  console.log('- RFQs: 7 covering DRAFT/SENT/IN_REVIEW/CLOSED/CANCELLED + all invitation states');
  console.log('- Urgent orders: 11 (DRAFT×2, SENT live 0/1 response, cap-reached, revisions, revision-limit, expired, closed, cancelled, unlimited)');
  console.log('- Quotations: 6 (DRAFT, SUBMITTED, APPROVED, REJECTED, CLOSED; FULL/PARTIAL/UNAVAILABLE)');
  console.log('- Awards: 4 allocations (quantity-split, multi-item, outcomes recorded)');
  console.log('- Notifications: 26 (all NotificationTypes exercised)');
  console.log('- Activities: 16 (pharmacy + 2 suppliers across RFQ/QUOTATION/PROCUREMENT/CATALOG/ORGANIZATION)');
  console.log('- Subscriptions: ACTIVE (healthcare), TRIALING (medsupply), CANCELED/expired (pharmadist), NONE (evergreen)');
  console.log('- Verification: ENABLED (GRACE_PERIOD/30d); accounts for VERIFIED, grace, expired-grace,');
  console.log('  no-deadline, UNDER_REVIEW, ACTION_REQUIRED, SUSPENDED — all users: Admin@12345\n');
}

async function main() {
  console.log('\nStarting database seed...');
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}\n`);

  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    await seedProduction();
    return;
  }

  // The demo seed WIPES the database first. Refuse to run it against anything
  // that isn't clearly a local database unless explicitly allowed.
  const host = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? '').hostname;
    } catch {
      return '';
    }
  })();
  const isLocal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
  if (!isLocal && process.env.ALLOW_DEMO_SEED !== '1') {
    throw new Error(
      `Refusing to run the destructive demo seed against database host "${host}". ` +
        'Set NODE_ENV=production for the safe production seed, or ALLOW_DEMO_SEED=1 to wipe and load demo data.',
    );
  }
  await seedDevelopment();
}

main()
  .catch((e) => {
    console.error('\n❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
