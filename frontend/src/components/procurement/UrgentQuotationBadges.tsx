'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { Quotation } from '@/types/rfq';

export interface WinnerIds {
  bestPrice?: string;
  bestExpiry?: string;
  bestDiscount?: string;
  recommended?: string;
}

const FACTOR_WEIGHTS = { price: 3, expiry: 2, discount: 1 } as const;

/** Best (highest) discount offered across the quotation's items. */
function itemDiscount(q: Quotation): number {
  return q.items.reduce(
    (max, item) => Math.max(max, item.discountPercent ?? 0),
    0,
  );
}

/** Earliest expiry across the quotation's items (null if none provided). */
function earliestExpiry(q: Quotation): number | null {
  const dates = q.items
    .map((item) => (item.expiryDate ? new Date(item.expiryDate).getTime() : null))
    .filter((t): t is number => t != null);
  return dates.length > 0 ? Math.min(...dates) : null;
}

/**
 * Inline "comparison" for urgent requests — instead of a dedicated side-by-side
 * comparison page, each quotation card carries badges for the factor it wins:
 * best price, best expiry, best discount, and an overall recommended pick.
 */
export function useUrgentWinners(
  quotations: Quotation[],
): WinnerIds {
  return useMemo(() => {
    const active = quotations.filter((q) => q.items.length > 0);
    if (active.length === 0) return {};

    const metrics = active.map((q) => {
      const discount = (itemDiscount(q));
      return {
        id: q.id,
        // Multi-product requests: compare on total effective cost.
        price: q.items.reduce(
          (sum, item) =>
            sum + Number(item.unitPrice) * (1 - (item.discountPercent ?? 0) / 100),
          0,
        ),
        // Medicines: the earliest expiry in the order is the one that matters.
        expiry: earliestExpiry(q),
        discount,
      };
    });

    const bestPrice = metrics.reduce((a, b) => (b.price < a.price ? b : a));
    const withExpiry = metrics.filter((m) => m.expiry != null);
    const bestExpiry =
      withExpiry.length > 1
        ? withExpiry.reduce((a, b) => ((b.expiry ?? 0) > (a.expiry ?? 0) ? b : a))
        : undefined;
    const withDiscount = metrics.filter((m) => m.discount > 0);
    const bestDiscount =
      withDiscount.length > 1
        ? withDiscount.reduce((a, b) => (b.discount > a.discount ? b : a))
        : undefined;

    // Recommended = most weighted factor wins; ties broken by lowest price.
    const scores = new Map<string, number>();
    for (const m of metrics) scores.set(m.id, 0);
    if (bestPrice && new Set(metrics.map((m) => m.price)).size > 1) {
      scores.set(bestPrice.id, (scores.get(bestPrice.id) ?? 0) + FACTOR_WEIGHTS.price);
    }
    if (bestExpiry) {
      scores.set(bestExpiry.id, (scores.get(bestExpiry.id) ?? 0) + FACTOR_WEIGHTS.expiry);
    }
    if (bestDiscount) {
      scores.set(bestDiscount.id, (scores.get(bestDiscount.id) ?? 0) + FACTOR_WEIGHTS.discount);
    }
    let recommended: string | undefined;
    let maxScore = 0;
    for (const [id, score] of scores) {
      if (score > maxScore) {
        maxScore = score;
        recommended = id;
      }
    }

    return {
      ...(new Set(metrics.map((m) => m.price)).size > 1 && { bestPrice: bestPrice.id }),
      ...(bestExpiry && { bestExpiry: bestExpiry.id }),
      ...(bestDiscount && { bestDiscount: bestDiscount.id }),
      ...(maxScore > 0 && recommended !== undefined && { recommended }),
    };
  }, [quotations]);
}

export function UrgentQuotationBadgesRow({
  quotationId,
  winners,
  className,
}: {
  quotationId: string;
  winners: WinnerIds;
  className?: string;
}) {
  const t = useTranslations('urgent');

  const badges: Array<{ label: string; variant: 'success' | 'info' | 'warning' }> = [];
  if (winners.recommended === quotationId) {
    badges.push({ label: t('badgeRecommended'), variant: 'warning' });
  }
  if (winners.bestPrice === quotationId) {
    badges.push({ label: t('badgeBestPrice'), variant: 'success' });
  }
  if (winners.bestExpiry === quotationId) {
    badges.push({ label: t('badgeBestExpiry'), variant: 'info' });
  }
  if (winners.bestDiscount === quotationId) {
    badges.push({ label: t('badgeBestDiscount'), variant: 'success' });
  }

  if (badges.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className || ''}`}>
      {badges.map((badge) => (
        <StatusBadge key={badge.label} label={badge.label} variant={badge.variant} />
      ))}
    </div>
  );
}
