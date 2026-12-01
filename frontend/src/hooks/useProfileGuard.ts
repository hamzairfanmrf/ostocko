'use client';

import { useVerificationStatus } from '@/hooks/useVerification';

/**
 * Single source of truth for the org's onboarding gate status.
 *
 * Rules (in order of priority):
 *   1. profileComplete   — org has filled in all required fields
 *   2. verificationReady — profile is complete AND (verification not required
 *                          OR the org already has marketplace access)
 *
 * Anything that sits behind the marketplace (RFQs, urgent orders, etc.)
 * should check `verificationReady`.  Things that just need a complete org
 * (banners, sidebar locks) should check `profileComplete`.
 */
export function useProfileGuard() {
  const { data: status, isLoading } = useVerificationStatus();

  const profileComplete = isLoading ? false : (status?.profileComplete ?? false);

  const verificationReady =
    profileComplete &&
    (!status?.verificationRequired || status.marketplaceAllowed === true);

  return {
    isLoading,
    profileComplete,
    verificationReady,
    /** True while verification is required but the grace period is still active */
    inGracePeriod:
      profileComplete &&
      (status?.verificationRequired ?? false) &&
      (status?.marketplaceAllowed ?? false),
    /** Raw verification status response for consumers that need more detail */
    verificationStatus: status,
  };
}
