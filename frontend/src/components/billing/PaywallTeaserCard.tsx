'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Lock, ArrowRight } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { usePaywallContext, type PaywallIntent } from '@/hooks/usePaywall';

export interface PaywallTeaserCardProps {
  feature: string;
  intent: PaywallIntent;
  resourceId?: string;
  title?: string;
  description?: string;
}

export function PaywallTeaserCard({
  feature,
  intent,
  resourceId,
  title,
  description,
}: PaywallTeaserCardProps) {
  const router = useRouter();
  const { data: context } = usePaywallContext(feature, intent, resourceId);

  const teasers = context?.upsell?.teasers ?? [];
  const planName = context?.subscription?.planName || 'Current Plan';

  const quotationsCount = teasers.find((t) => t.id === 'quotations')?.count ?? 0;
  const matchingCount = teasers.find((t) => t.id === 'matching')?.count ?? 0;

  const displayTitle = title || 'Unlock Complete Quotations & Side-by-Side Comparison';

  const handleUnlockClick = () => {
    router.push(ROUTES.BILLING_PRICING);
  };

  const renderDescription = () => {
    if (description) {
      return <span className="text-muted-foreground">{description}</span>;
    }

    if (quotationsCount > 0) {
      return (
        <span className="text-muted-foreground">
          Unlock to see <strong className="font-semibold text-foreground">{quotationsCount} quotations</strong>
          {matchingCount > 0 ? (
            <>
              {' '}(
              <strong className="font-semibold text-foreground">
                {matchingCount} matching your exact requirements
              </strong>
              )
            </>
          ) : null}{' '}
          waiting on this request. Upgrade your{' '}
          <strong className="font-semibold text-foreground">{planName}</strong> to view full details and compare suppliers.
        </span>
      );
    }

    return (
      <span className="text-muted-foreground">
        Detailed quotation metrics, supplier coverage breakdowns, and price comparison matrix are locked on your current{' '}
        <strong className="font-semibold text-foreground">{planName}</strong>. Upgrade now to view full offer details.
      </span>
    );
  };

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Lock size={15} />
            </div>
            <h3 className="text-base font-semibold text-foreground">{displayTitle}</h3>
          </div>
          <div className="text-sm leading-relaxed">{renderDescription()}</div>
        </div>

        <Button
          onClick={handleUnlockClick}
          className="shrink-0 font-semibold"
          size="sm"
          rightIcon={<ArrowRight size={14} />}
        >
          Unlock & Upgrade Plan
        </Button>
      </div>
    </div>
  );
}
