import type {
  Organization,
  OrganizationSubscription,
  PrismaClient,
} from '../../src/prisma/generated/client.js';
import { seedExampleSubscriptions } from './subscriptions/demo.seed.js';

export interface SeededSubscriptions {
  activeSubscription: OrganizationSubscription;
  trialSubscription: OrganizationSubscription;
  expiredSubscription: OrganizationSubscription;
}

interface SeedSubscriptionsInput {
  pharmacyOrg: Organization;
  supplierOrg1: Organization;
  supplierOrg2: Organization;
}

/**
 * Seeds the sandbox billing provider's customer + subscription projection for
 * the demo organizations. Every case the app cares about is represented:
 *   - pharmacyOrg  → ACTIVE (billed monthly, mid-cycle)
 *   - supplierOrg1 → TRIALING (mid-trial)
 *   - supplierOrg2 → CANCELED (expired, period ended in the past)
 *   - noSubOrg     → deliberately left without any subscription
 */
export async function seedSubscriptions(
  prisma: PrismaClient,
  input: SeedSubscriptionsInput,
): Promise<SeededSubscriptions> {
  console.log('  → Seeding organization subscriptions...');

  const provider = await prisma.billingProvider.findFirstOrThrow({
    where: { providerKey: 'paddle', environment: 'sandbox', status: 'ACTIVE' },
  });

  return seedExampleSubscriptions(prisma, { provider, ...input });
}