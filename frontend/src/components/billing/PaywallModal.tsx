'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Shield, ArrowRight } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { usePaywallContext, type PaywallIntent } from '@/hooks/usePaywall';
import { useVerificationStatus } from '@/hooks';
import { useTranslations } from 'next-intl';

export interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  feature: string;
  intent: PaywallIntent;
  resourceId?: string;
  customTitle?: string;
  customDescription?: string;
}

export function PaywallModal({
  isOpen,
  onClose,
  feature,
  intent,
  resourceId,
  customTitle,
  customDescription,
}: PaywallModalProps) {
  const router = useRouter();
  const t = useTranslations('verification');
  const tp = useTranslations('paywall');

  const { data: context } = usePaywallContext(feature, intent, resourceId, {
    enabled: isOpen,
  });

  const { data: verification } = useVerificationStatus();

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Verification takes priority over the subscription paywall: complete
  // mandatory verification first, then subscribe.
  const verificationBlocked =
    verification?.verificationRequired === true &&
    verification.status !== 'VERIFIED';

  const handleUpgrade = () => {
    onClose();
    router.push(ROUTES.BILLING_PRICING);
  };

  const handleCompleteVerification = () => {
    onClose();
    router.push(ROUTES.SETTINGS_ORGANIZATION);
  };

  const verificationContent = () => {
    const status = verification?.status;
    if (status === 'UNDER_REVIEW') {
      return {
        title: t('underReviewTitle'),
        description: t('underReviewMessage'),
        action: t('goToVerification'),
      };
    }
    if (status === 'SUSPENDED') {
      return {
        title: t('marketplaceAccessLocked'),
        description: t('marketplaceAccessLockedMessage'),
        action: t('goToVerification'),
      };
    }
    return {
      title: t('gracePeriodTitle'),
      description: t('marketplaceAccessLockedMessage'),
      action: t('completeVerification'),
    };
  };

  const reason = context?.reason ?? 'limit_reached';
  const check = context?.check;
  const teasers = context?.upsell?.teasers ?? [];
  const planName = context?.subscription?.planName || 'Current Plan';

  const usage = check?.usage ?? 0;
  const limit = check?.limit ?? 0;

  const quotationsCount = teasers.find((t) => t.id === 'quotations')?.count ?? 0;
  const matchingCount = teasers.find((t) => t.id === 'matching')?.count ?? 0;
  const hiddenCount = teasers.find((t) => t.id === 'hidden')?.count ?? 0;

  const featureLabel =
    feature === 'rfq'
      ? tp('featureRfq')
      : feature === 'quotation'
        ? tp('featureQuotation')
        : feature === 'urgent_order'
          ? tp('featureUrgentOrder')
          : feature === 'urgent_order_quotation'
            ? tp('featureUrgentOrderQuotation')
            : feature === 'supplier_management'
              ? tp('featureSupplier')
              : feature;

  // Title and inline highlighted description resolution
  const renderContent = () => {
    if (verificationBlocked) {
      const v = verificationContent();
      return {
        title: v.title,
        description: <span className="text-muted-foreground">{v.description}</span>,
      };
    }

    if (customTitle && customDescription) {
      return {
        title: customTitle,
        description: <span className="text-muted-foreground">{customDescription}</span>,
      };
    }

    if (reason === 'subscription_expired') {
      return {
        title: tp('subscriptionExpiredTitle'),
        description: (
          <span className="text-muted-foreground">
            {tp('subscriptionExpiredDesc', { planName })}
          </span>
        ),
      };
    }

    if (reason === 'no_subscription') {
      return {
        title: tp('subscriptionRequiredTitle'),
        description: (
          <span className="text-muted-foreground">
            {tp('subscriptionRequiredDesc', { featureLabel })}
          </span>
        ),
      };
    }

    if (reason === 'feature_disabled') {
      return {
        title: tp('featureNotIncludedTitle'),
        description: (
          <span className="text-muted-foreground">
            {tp('featureNotIncludedDesc', { featureLabel, planName })}
          </span>
        ),
      };
    }

    if (intent === 'create') {
      return {
        title: tp('planLimitReachedTitle'),
        description: (
          <span className="text-muted-foreground">
            {usage > 0 || limit > 0
              ? tp('planLimitReachedDescWithUsage', { usage: String(usage), limit: String(limit), planName })
              : tp('planLimitReachedDesc', { planName })}
          </span>
        ),
      };
    }

    if (intent === 'list') {
      return {
        title: hiddenCount > 0 ? tp('unlockWaitingItemsTitle', { hiddenCount: String(hiddenCount) }) : tp('unlockCompleteListTitle'),
        description: (
          <span className="text-muted-foreground">
            {hiddenCount > 0
              ? tp('unlockWaitingDesc', { hiddenCount: String(hiddenCount), featureLabel, planName })
              : tp('unlockPaginationDesc', { planName })}
          </span>
        ),
      };
    }

    return {
      title: tp('unlockInsightsTitle'),
      description: (
        <span className="text-muted-foreground">
          {quotationsCount > 0
            ? matchingCount > 0
              ? tp('unlockInsightsDescWithQuotations', { quotationsCount: String(quotationsCount), matchingCount: String(matchingCount), planName })
              : tp('unlockInsightsDescWithQuotationsSingle', { quotationsCount: String(quotationsCount), planName })
            : tp('unlockInsightsDesc', { planName })}
        </span>
      ),
    };
  };

  const { title, description } = renderContent();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="max-w-md w-full flex flex-col bg-card rounded-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Content */}
        <div className="px-6 py-6">
          <div className="flex items-start gap-4">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: 'var(--color-warning-subtle)' }}
            >
              {verificationBlocked ? (
                <Shield size={24} style={{ color: 'var(--color-warning)' }} />
              ) : (
                <Lock size={24} style={{ color: 'var(--color-warning)' }} />
              )}
            </div>
            <div className="flex-1 space-y-2">
              <h3 className="text-xl font-semibold text-foreground">{title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {description}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border">
          <Button variant="outline" onClick={onClose}>
            {tp('cancel')}
          </Button>
          {verificationBlocked ? (
            <Button
              onClick={handleCompleteVerification}
              rightIcon={<ArrowRight size={14} />}
              className="font-semibold"
            >
              {verificationContent().action}
            </Button>
          ) : (
            <Button
              onClick={handleUpgrade}
              rightIcon={<ArrowRight size={14} />}
              className="font-semibold"
            >
              {tp('unlockUpgradePlan')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
