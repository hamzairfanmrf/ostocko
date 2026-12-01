'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { ArrowRight, X } from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import { useOrgBillingStatus } from '@/hooks';
import { useProfileGuard } from '@/hooks/useProfileGuard';

/**
 * Engaging promotional banner shown on dashboard pages while the organization is
 * restricted (subscription requirement enforced + no active subscription).
 * Highlights benefits and redirects to the subscription/pricing page.
 *
 * Suppressed until the org has completed its profile and verification so the
 * user isn't bombarded with unrelated upgrade prompts during initial setup.
 */
export function SubscriptionRequiredBanner() {
  const t = useTranslations('subscription');
  const { data: status, isLoading } = useOrgBillingStatus();
  const { profileComplete, verificationReady } = useProfileGuard();
  const [isDismissed, setIsDismissed] = useState(false);

  // Don't show until profile + verification are sorted; those have their own banners
  if (!profileComplete || !verificationReady) return null;

  if (isLoading || status?.restriction.restricted !== true || isDismissed) return null;

  return (
    <SubscriptionBanner
      variant="required"
      title={t('bannerTitle')}
      message={t('bannerMessage')}
      actionLabel={t('bannerAction')}
      actionHref={ROUTES.BILLING_PRICING}
      dismissLabel={t('bannerDismiss')}
      onDismiss={() => setIsDismissed(true)}
    />
  );
}

/**
 * Reusable subscription banner component with consistent layout
 * Used for both success messages and subscription requirement alerts
 */
export function SubscriptionBanner({
  variant = 'required',
  title,
  message,
  actionLabel,
  actionHref,
  onAction,
  dismissLabel,
  onDismiss,
}: {
  variant?: 'success' | 'required' | 'warning';
  title: string;
  message: string;
  actionLabel: string;
  actionHref?: string;
  onAction?: () => void;
  dismissLabel: string;
  onDismiss: () => void;
}) {
  const gradientClass =
    variant === 'success'
      ? 'from-success/5 via-success/10 to-success/5'
      : variant === 'warning'
        ? 'from-warning/5 via-warning/10 to-warning/5'
        : 'from-primary/5 via-secondary-accent/5 to-primary/5';

  return (
    <div className={`bg-gradient-to-r ${gradientClass}`}>
      <div className="px-6 py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          {/* Content */}
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-foreground mb-1">{title}</h3>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {actionHref ? (
              <Link
                href={actionHref}
                className="group inline-flex items-center gap-1.5 rounded-btn bg-primary px-4 py-2 text-sm font-medium text-white transition-all hover:bg-primary-hover hover:shadow-md"
              >
                {actionLabel}
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            ) : (
              <button
                type="button"
                onClick={onAction}
                className="group inline-flex items-center gap-1.5 rounded-btn bg-primary px-4 py-2 text-sm font-medium text-white transition-all hover:bg-primary-hover hover:shadow-md"
              >
                {actionLabel}
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </button>
            )}

            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex items-center justify-center w-8 h-8 rounded-btn text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label={dismissLabel}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
