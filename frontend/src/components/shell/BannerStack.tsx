'use client';

import { SubscriptionRequiredBanner } from '@/components/billing/SubscriptionRequiredBanner';
import { MarketplaceGracePeriodBanner } from '@/components/verification/MarketplaceAccessGuard';
import { ProfileIncompleteBanner } from '@/components/shell/ProfileIncompleteBanner';

/**
 * Global announcement section rendered above the page content on every
 * dashboard page.
 *
 * Banner priority (top to bottom):
 *   1. Profile incomplete — org hasn't filled in required fields yet.
 *      Subscription / verification banners are suppressed until resolved.
 *   2. Verification grace-period — profile done, verification pending.
 *   3. Subscription required — profile + verification done but no active plan.
 *
 * Each banner controls its own visibility so adding a new one is just adding
 * a component here.
 */
export function BannerStack() {
  return (
    <div className="divide-y divide-border empty:hidden">
      <ProfileIncompleteBanner />
      <MarketplaceGracePeriodBanner />
      <SubscriptionRequiredBanner />
    </div>
  );
}
