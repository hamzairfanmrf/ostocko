'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Minus,
  RefreshCcw,
} from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { formatCurrency } from '@/lib/utils';
import { formatDate } from '@/lib/date';
import type { SubscriptionChangePreviewResponse } from '@/types/billing';

interface ChangePlanPreviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  preview: SubscriptionChangePreviewResponse | null;
  isPending: boolean;
  onConfirm: () => void;
}

export function ChangePlanPreviewDialog({
  isOpen,
  onClose,
  preview,
  isPending,
  onConfirm,
}: ChangePlanPreviewDialogProps) {
  const t = useTranslations('pricing');

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose, isPending]);

  if (!isOpen || !preview) return null;

  const { current, targetPlan, targetPrice, preview: proration } = preview;
  const action = proration.action ?? 'none';
  const amountMajor = proration.proratedAmount / 100;

  const ProrationIcon =
    action === 'charge'
      ? ArrowUpRight
      : action === 'credit'
        ? ArrowDownRight
        : Minus;

  const prorationLabel =
    action === 'charge'
      ? t('previewCharge', {
          amount: formatCurrency(amountMajor, proration.currency),
        })
      : action === 'credit'
        ? t('previewCredit', {
            amount: formatCurrency(amountMajor, proration.currency),
          })
        : t('previewNone');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) onClose();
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
              style={{ background: 'var(--color-primary-subtle)' }}
            >
              <RefreshCcw
                size={24}
                style={{ color: 'var(--color-primary)' }}
              />
            </div>
            <div className="flex-1 space-y-2">
              <h3 className="text-xl font-semibold text-foreground">
                {t('previewTitle')}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {t('previewDesc')}
              </p>
            </div>
          </div>

          {/* Current → Target */}
          <div className="mt-5 rounded-card border border-border p-4 space-y-3">
            <PlanRow
              label={t('previewCurrent')}
              name={current.planName}
              amount={formatCurrency(
                current.amount / 100,
                current.currency,
              )}
              interval={intervalLabel(
                current.billingInterval,
                current.billingIntervalCount,
              )}
            />
            <div className="flex items-center justify-center">
              <ArrowRight
                size={16}
                className="text-muted-foreground"
              />
            </div>
            <PlanRow
              label={t('previewTarget')}
              name={targetPlan.name}
              amount={formatCurrency(
                targetPrice.amount / 100,
                targetPrice.currency,
              )}
              interval={intervalLabel(
                targetPrice.billingInterval,
                targetPrice.billingIntervalCount,
              )}
            />
          </div>

          {/* Proration */}
          <div className="mt-4 flex items-center gap-3 rounded-card border border-border p-4">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
              style={{
                background:
                  action === 'credit'
                    ? 'var(--color-success-subtle)'
                    : 'var(--color-muted)',
              }}
            >
              <ProrationIcon
                size={18}
                className={
                  action === 'credit'
                    ? 'text-success'
                    : 'text-foreground'
                }
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">
                {prorationLabel}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('previewProrationInfo')}
              </p>
            </div>
          </div>

          {/* Next billing date */}
          {proration.nextBilledAt && (
            <p className="mt-4 flex items-center justify-between gap-4 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <Calendar size={15} />
                {t('previewNextBilled')}
              </span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatDate(proration.nextBilledAt)}
              </span>
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isPending}
          >
            {t('previewKeep')}
          </Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            isLoading={isPending}
          >
            {t('previewConfirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PlanRow({
  label,
  name,
  amount,
  interval,
}: {
  label: string;
  name: string;
  amount: string;
  interval: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-semibold text-foreground truncate mt-0.5">
          {name}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-sm font-semibold text-foreground tabular-nums">
          {amount}
          <span className="font-normal text-muted-foreground"> {interval}</span>
        </p>
      </div>
    </div>
  );
}

function intervalLabel(interval: string, count: number): string {
  const label =
    interval === 'month'
      ? 'month'
      : interval === 'year'
        ? 'year'
        : 'day';
  const isPlural = count > 1;
  const unit = `${label}${isPlural ? 's' : ''}`;
  return isPlural ? `/every ${count} ${unit}` : `/${unit}`;
}
