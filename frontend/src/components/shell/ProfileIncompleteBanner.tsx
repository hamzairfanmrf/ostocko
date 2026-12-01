'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { SubscriptionBanner } from '@/components/billing/SubscriptionRequiredBanner';
import { ROUTES } from '@/constants/routes';
import { useProfileGuard } from '@/hooks/useProfileGuard';

/**
 * Inline notices shown in the global banner stack during the initial
 * onboarding flow.  Two sequential prompts cover the two mandatory steps:
 *
 *   1. Complete profile  — always shown first when profileComplete === false.
 *   2. Submit verification — shown once profile is done but verification has
 *      not yet been submitted (status === PENDING_VERIFICATION) and the org's
 *      plan requires it.
 *
 * Both are dismissible per session (no persistence needed — the user will
 * see them again on next login until they act).
 *
 * The subscription banner and grace-period banner in BannerStack will handle
 * subsequent steps; these two are suppressed once no longer relevant so the
 * stack stays tidy.
 */
export function ProfileIncompleteBanner() {
  const t = useTranslations('organization');
  const tVerification = useTranslations('verification');
  const router = useRouter();
  const { isLoading, profileComplete, verificationStatus } = useProfileGuard();
  const [profileDismissed, setProfileDismissed] = useState(false);
  const [verificationDismissed, setVerificationDismissed] = useState(false);

  if (isLoading) return null;

  // ── Banner 1: profile incomplete ─────────────────────────────────────────
  if (!profileComplete && !profileDismissed) {
    return (
      <SubscriptionBanner
        variant="warning"
        title={t('profileIncompleteTitle')}
        message={t('profileIncompleteMessage')}
        actionLabel={t('completeProfile')}
        onAction={() => {
          setProfileDismissed(true);
          router.push(ROUTES.SETTINGS_ORGANIZATION);
        }}
        dismissLabel={t('dismiss')}
        onDismiss={() => setProfileDismissed(true)}
      />
    );
  }

  // ── Banner 2: verification not yet submitted ──────────────────────────────
  // Only show when: profile is complete, verification is required, and the
  // org hasn't submitted anything yet (PENDING_VERIFICATION status).
  // Suppressed when the grace-period banner is active — that banner already
  // covers the same PENDING state with a deadline and progress (e.g. 1/4),
  // so showing both is duplicate noise. Grace banner handles all PENDING
  // with marketplaceAllowed + deadline.
  const hasGraceActive =
    !!verificationStatus?.verificationDeadline && !!verificationStatus?.marketplaceAllowed;
  const needsVerificationSubmit =
    profileComplete &&
    verificationStatus?.verificationRequired === true &&
    verificationStatus.status === 'PENDING_VERIFICATION' &&
    !hasGraceActive;

  if (needsVerificationSubmit && !verificationDismissed) {
    return (
      <SubscriptionBanner
        variant="warning"
        title={tVerification('submitVerificationTitle')}
        message={tVerification('submitVerificationMessage')}
        actionLabel={tVerification('completeVerification')}
        onAction={() => {
          setVerificationDismissed(true);
          router.push(ROUTES.SETTINGS_ORGANIZATION);
        }}
        dismissLabel={tVerification('bannerDismiss')}
        onDismiss={() => setVerificationDismissed(true)}
      />
    );
  }

  return null;
}
