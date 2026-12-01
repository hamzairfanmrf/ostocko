'use client';

import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComparisonRecommendation } from '@/types/comparison';

/**
 * Translated, explainable summary of a backend recommendation:
 * why this supplier (reason codes), what to watch out for (warnings),
 * and how much it saves vs. the average quote. Falls back to the
 * English `reason` string for older API responses.
 */
export function RecommendationSummary({
  recommendation,
  compact = false,
}: {
  recommendation: ComparisonRecommendation;
  compact?: boolean;
}) {
  const t = useTranslations('comparison.recommendation');
  const codes = recommendation.reasonCodes ?? [];
  const warnings = recommendation.warnings ?? [];
  const savings = recommendation.savingsVsAveragePercent;
  const allocations = recommendation.allocations ?? [];
  const textSize = compact ? 'text-[10px]' : 'text-[11px]';

  return (
    <div className={`mt-1 flex flex-col gap-0.5 leading-tight ${textSize}`}>
      <div className="text-muted-foreground">
        {codes.length > 0
          ? codes.map((c) => t(`reasons.${c}`)).join(' · ')
          : recommendation.reason}
        {typeof recommendation.score === 'number' && (
          <span className="ml-1 text-muted-foreground/70">
            · {t('score', { score: Math.round(recommendation.score) })}
          </span>
        )}
      </div>
      {savings != null && savings > 0.5 && (
        <div className="text-success font-medium">
          {t('savingsVsAverage', { percent: savings.toFixed(1) })}
        </div>
      )}
      {allocations.length > 1 && (
        <div className="text-foreground">
          {t('splitSummary', {
            parts: allocations
              .map((a) => `${a.supplierName} × ${a.quantity.toLocaleString()}`)
              .join(' + '),
          })}
        </div>
      )}
      {warnings.length > 0 && (
        <div className="flex items-start gap-1 text-amber-600">
          <AlertTriangle size={11} className="mt-[1px] flex-shrink-0" />
          <span>{warnings.map((w) => t(`warnings.${w}`)).join(' · ')}</span>
        </div>
      )}
    </div>
  );
}
