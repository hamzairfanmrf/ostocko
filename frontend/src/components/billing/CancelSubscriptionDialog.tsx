'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { useCancelSubscription } from '@/hooks';
import { formatCurrency } from '@/lib/utils';
import type { OrganizationSubscriptionResponse } from '@/types/billing';

interface CancelSubscriptionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  subscription: OrganizationSubscriptionResponse;
  pendingCancel: boolean;
}

type EffectiveFrom = 'immediately' | 'next_billing_period';

export function CancelSubscriptionDialog({
  isOpen,
  onClose,
  subscription,
  pendingCancel,
}: CancelSubscriptionDialogProps) {
  const t = useTranslations('manageSubscription');
  const tPricing = useTranslations('pricing');
  const cancelMutation = useCancelSubscription();
  const [effectiveFrom, setEffectiveFrom] =
    useState<EffectiveFrom>('next_billing_period');

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEffectiveFrom('next_billing_period');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cancelMutation.isPending) onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose, cancelMutation.isPending]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    cancelMutation.mutate(
      { effectiveFrom },
      { onSuccess: () => onClose() },
    );
  };

  const endDate =
    effectiveFrom === 'immediately'
      ? new Date().toLocaleDateString()
      : formatDate(subscription.nextBilledAt);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget && !cancelMutation.isPending) {
          onClose();
        }
      }}
    >
      <div
        className="max-w-md w-full flex flex-col bg-card rounded-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-6">
          <div className="flex items-start gap-4">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: 'var(--color-destructive-subtle)' }}
            >
              <AlertTriangle
                size={24}
                style={{ color: 'var(--color-destructive)' }}
              />
            </div>
            <div className="flex-1 space-y-2">
              <h3 className="text-xl font-semibold text-foreground">
                {t('cancelDialogTitle')}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {t('cancelDialogDesc', { plan: subscription.planName })}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <label
              className={`flex items-start gap-3 rounded-card border p-4 cursor-pointer transition-colors ${
                effectiveFrom === 'next_billing_period'
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:border-border'
              }`}
            >
              <input
                type="radio"
                name="cancel-effective"
                className="mt-1"
                style={{ accentColor: 'var(--color-primary)' }}
                checked={effectiveFrom === 'next_billing_period'}
                onChange={() => setEffectiveFrom('next_billing_period')}
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">
                  {t('cancelAtPeriodEnd')}
                </span>
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {t('cancelPeriodEndInfo', {
                    date: formatDate(subscription.nextBilledAt),
                  })}
                </span>
              </span>
            </label>

            <label
              className={`flex items-start gap-3 rounded-card border p-4 cursor-pointer transition-colors ${
                effectiveFrom === 'immediately'
                  ? 'border-destructive/50 bg-destructive/5'
                  : 'border-border hover:border-border'
              }`}
            >
              <input
                type="radio"
                name="cancel-effective"
                className="mt-1"
                style={{ accentColor: 'var(--color-destructive)' }}
                checked={effectiveFrom === 'immediately'}
                onChange={() => setEffectiveFrom('immediately')}
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">
                  {t('cancelImmediately')}
                </span>
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {t('cancelImmediatelyInfo')}
                </span>
              </span>
            </label>
          </div>

          <p className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>{t('currentPrice')}:</span>
            <span className="font-semibold text-foreground tabular-nums">
              {formatCurrency(subscription.amount / 100, subscription.currency)}
              <span className="font-normal text-muted-foreground">
                {' '}
                /{intervalLabel(subscription.billingInterval, subscription.billingIntervalCount, tPricing)}
              </span>
            </span>
          </p>

          <p className="mt-3 text-sm text-muted-foreground">
            {t('cancelEffective', { date: endDate })}
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={cancelMutation.isPending}
          >
            {t('keepSubscription')}
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            isLoading={cancelMutation.isPending}
            disabled={pendingCancel}
          >
            {t('cancelConfirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function intervalLabel(
  interval: string,
  count: number,
  tPricing: ReturnType<typeof useTranslations<'pricing'>>,
): string {
  const normalized = interval.toLowerCase();
  const cap = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  if (count > 1) {
    const key = `everyCount${cap}` as 'everyCountDay' | 'everyCountMonth' | 'everyCountYear';
    try {
      return tPricing(key, { count });
    } catch {
      return `every ${count} ${normalized}s`;
    }
  }
  const key = `perInterval${cap}` as 'perIntervalDay' | 'perIntervalMonth' | 'perIntervalYear';
  try {
    const val = tPricing(key);
    return val.replace(/^per\s+/i, '').trim() || normalized;
  } catch {
    return normalized;
  }
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString();
}
