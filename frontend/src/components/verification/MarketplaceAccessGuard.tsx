'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useOrgBillingStatus, useVerificationStatus } from '@/hooks';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { SubscriptionBanner } from '@/components/billing/SubscriptionRequiredBanner';
import { ROUTES } from '@/constants/routes';
import { PLATFORM_SETUP_TOTAL } from '@/constants/onboarding';
import { useProfileGuard } from '@/hooks/useProfileGuard';
import { VerificationStatusResponse } from '@/types/verification';
import { OrgBillingStatusResponse } from '@/types/billing';

/**
 * Guards any page that requires a complete org profile + marketplace access.
 *
 * Behaviour:
 *   - While loading: show a centered spinner (prevents content flash).
 *   - Profile incomplete → instant redirect to /app/organization.
 *   - Verification required & marketplace blocked → instant redirect to /app/organization.
 *   - Otherwise: render children as-is.
 *
 * No blocking UI cards — the redirect fires immediately so users never see a
 * dead-end page; they land straight on the settings page where they can act.
 */
export function MarketplaceAccessGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isLoading, profileComplete, verificationReady } = useProfileGuard();

  // ── Gate 1: profile completion ──
  useEffect(() => {
    if (!isLoading && !profileComplete) {
      router.replace(ROUTES.SETTINGS_ORGANIZATION);
    }
  }, [profileComplete, isLoading, router]);

  // ── Gate 2: verification ──
  useEffect(() => {
    if (!isLoading && profileComplete && !verificationReady) {
      router.replace(ROUTES.SETTINGS_ORGANIZATION);
    }
  }, [verificationReady, profileComplete, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // Still waiting for redirect to fire — render nothing to avoid a flash
  if (!profileComplete || !verificationReady) {
    return null;
  }

  return <>{children}</>;
}

/**
 * Count how many of the platform setup steps are actually complete, so the
 * banner shows real progress (e.g. profile + documents done, verification
 * submitted, subscription active) instead of the fixed step number.
 */
function getCompletedSetupSteps(
  status: VerificationStatusResponse | undefined,
  billingStatus: OrgBillingStatusResponse | undefined,
): number {
  const verificationSubmitted =
    !!status?.status && status.status !== 'PENDING_VERIFICATION';
  const documentsDone = (status?.missingRequirements?.length ?? 0) === 0;
  const subscriptionActive =
    !!billingStatus?.subscription &&
    (billingStatus.subscription.status === 'ACTIVE' ||
      billingStatus.subscription.status === 'TRIALING' ||
      billingStatus.subscription.status === 'PAST_DUE');

  return [
    verificationSubmitted,
    status?.profileComplete === true,
    documentsDone,
    subscriptionActive,
  ].filter(Boolean).length;
}

/**
 * Grace-period announcement shown while verification is required but the
 * organization still has marketplace access. Rendered in the global banner
 * stack so it matches the subscription banner styling.
 */
export function MarketplaceGracePeriodBanner() {
  const t = useTranslations('verification');
  const router = useRouter();
  const { data: status } = useVerificationStatus();
  const { data: billingStatus } = useOrgBillingStatus();
  const { profileComplete } = useProfileGuard();
  const [isDismissed, setIsDismissed] = useState(false);

  // Only prompt while the organization still has to act. Once submitted
  // (UNDER_REVIEW) or verified, the warning is no longer relevant.
  const needsAction =
    status?.status === 'PENDING_VERIFICATION' ||
    status?.status === 'ACTION_REQUIRED';

  // Suppress if profile isn't done yet — ProfileIncompleteBanner handles that step
  if (
    !profileComplete ||
    !status?.verificationRequired ||
    !needsAction ||
    !status.verificationDeadline ||
    !status.marketplaceAllowed ||
    isDismissed
  ) {
    return null;
  }

  const stepsDone = getCompletedSetupSteps(status, billingStatus);

  return (
    <SubscriptionBanner
      variant="warning"
      title={`${t('gracePeriodTitle')} (${stepsDone}/${PLATFORM_SETUP_TOTAL})`}
      message={t('gracePeriodMessage', {
        date: new Date(status.verificationDeadline).toLocaleDateString(),
      })}
      actionLabel={t('completeVerification')}
      onAction={() => router.push(ROUTES.SETTINGS_ORGANIZATION)}
      dismissLabel={t('bannerDismiss')}
      onDismiss={() => setIsDismissed(true)}
    />
  );
}
