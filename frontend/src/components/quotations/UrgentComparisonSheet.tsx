'use client';

import { useMemo, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ROUTES } from '@/constants/routes';
import { CheckCircle, TrendingUp, Info } from 'lucide-react';
// SupplierComparison: API ComparisonSupplierOffer has no logoUrl yet — show initials
// until backend extends DTO (see types/comparison.ts). Keeps rows visually distinct
// vs same DEFAULT_ORG_LOGO building icon for every supplier.
import { FormSheet } from '@/components/shared/FormSheet';
import { InlineNotice } from '@/components/shared/InlineNotice';
import { SearchableSelect } from '@/components/shared/SearchableSelect';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useComparison } from '@/hooks/useComparison';
import { formatCurrency } from '@/lib/utils';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';
import type { PriorityFactor } from '@/types/comparison';
import { getFactorLabels, FACTOR_PRIORITY, RECOMMENDED_FACTORS } from '@/types/comparison';

import { useTranslations } from 'next-intl';

interface UrgentComparisonSheetProps {
  rfqId: string;
  rfqNumber: string;
  rfqTitle: string;
  onClose: () => void;
  onPlaceOrder?: (allocations: Record<string, number>) => void;
}

const URGENT_OPTIONS: PriorityFactor[] = FACTOR_PRIORITY;

function getExpiryStatus(dateStr: string, locale: string): { label: string; color: string; dot: string } {
  const now = new Date();
  const expiry = new Date(dateStr);
  const monthsRemaining = (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
  const formatted = expiry.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
  if (monthsRemaining < 6) return { label: formatted, color: 'text-destructive', dot: 'bg-destructive' };
  if (monthsRemaining < 12) return { label: formatted, color: 'text-warning', dot: 'bg-warning' };
  return { label: formatted, color: 'text-success', dot: 'bg-success' };
}

export function UrgentComparisonSheet({ rfqId, rfqNumber, rfqTitle: _rfqTitle, onClose, onPlaceOrder }: UrgentComparisonSheetProps) {
  const tProcurement = useTranslations('procurement');
  const tUrgent = useTranslations('urgent');
  const router = useRouter();
  const { preferredCurrency } = useCurrencyContext();
  const locale = typeof navigator !== 'undefined' ? navigator.language : 'en';
  const [priorityFactors, setPriorityFactors] = useState<Set<PriorityFactor>>(new Set(RECOMMENDED_FACTORS));
  const factorLabels = useMemo(() => getFactorLabels((key: string) => tUrgent(key as never)), [tUrgent]);

  const factorValues = useMemo(
    () => FACTOR_PRIORITY.filter((f) => priorityFactors.has(f)),
    [priorityFactors],
  );

  const selectValue = useMemo(() => {
    const isExactlyRecommended =
      priorityFactors.size === RECOMMENDED_FACTORS.length &&
      RECOMMENDED_FACTORS.every((f) => priorityFactors.has(f));
    return isExactlyRecommended ? (['recommended'] as string[]) : [...factorValues];
  }, [priorityFactors, factorValues]);

  const { data: comparison, isLoading } = useComparison(rfqId, 0, 100, factorValues);

  const products = useMemo(() => comparison?.products ?? [], [comparison]);
  const insights = (comparison?.insights ?? []).filter((i) => URGENT_OPTIONS.includes(i.type as PriorityFactor));

  const handleFactorsChange = useCallback((values: string | string[]) => {
    const arr = Array.isArray(values) ? values : [values];
    if (arr.includes('recommended')) {
      setPriorityFactors(new Set(RECOMMENDED_FACTORS));
    } else {
      const factors = arr.filter((v): v is PriorityFactor =>
        FACTOR_PRIORITY.includes(v as PriorityFactor),
      );
      setPriorityFactors(factors.length > 0 ? new Set(factors) : new Set(RECOMMENDED_FACTORS));
    }
  }, []);

  const topRecommendation = useMemo(() => {
    for (const p of products) {
      if (p.recommendation) return p.recommendation;
    }
    return null;
  }, [products]);

  const topSupplier = useMemo(() => {
    if (!topRecommendation) return null;
    for (const p of products) {
      const offer = p.suppliers.find((s) => s.supplierId === topRecommendation.supplierId);
      if (offer) return offer;
    }
    return null;
  }, [products, topRecommendation]);

  const handlePlaceOrder = useCallback(() => {
    if (topSupplier?.quotationId) {
      if (onPlaceOrder) {
        const allocs: Record<string, number> = {};
        for (const product of products) {
          const rec = product.recommendation;
          if (rec) {
            const offer = product.suppliers.find(s => s.supplierId === rec.supplierId);
            if (offer) {
              allocs[offer.quotationItemId] = product.quantity;
            }
          }
        }
        onPlaceOrder(allocs);
      } else {
        onClose();
        router.push(ROUTES.QUOTATION_DETAIL(topSupplier.quotationId));
      }
    }
  }, [topSupplier, products, onPlaceOrder, onClose, router]);

  return (
    <FormSheet
      title={`${rfqNumber} — ${tUrgent('supplierComparison')}`}
      onClose={onClose}
      onSubmit={topSupplier ? handlePlaceOrder : onClose}
      submitLabel={topSupplier ? `${tProcurement('placeOrderWith')} ${topSupplier.supplierName}` : tUrgent('close')}
      submitDisabled={isLoading || (products.length > 0 && !topSupplier)}
      showCancelButton={false}
      width="w-full sm:w-[800px]"
      contentClassName="px-6 pt-6 pb-0 space-y-4 flex flex-col min-w-0"
    >
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <LoadingSpinner size="lg" />
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Info size={40} className="text-muted-foreground mb-3" />
          <p className="text-sm text-muted-foreground">{tUrgent('noComparisonData')}</p>
        </div>
      ) : (
        <>
          <InlineNotice
            variant="success"
            className="-mx-6 -mt-6 mb-4 border-success/30 px-6 py-4"
          >
            <p className="text-sm font-medium text-foreground">
              {topRecommendation && topSupplier
                ? tUrgent('bestPick', { name: topSupplier.supplierName })
                : tUrgent('supplierComparison')}
            </p>
            {topRecommendation && (
              <p className="text-xs text-muted-foreground mt-1">
                {topRecommendation.reason}
              </p>
            )}
          </InlineNotice>

          <div className="flex justify-end -mx-6 px-6">
            <div className="w-full sm:w-64">
              <SearchableSelect
              value={selectValue}
              onChange={handleFactorsChange}
              multiple
              exclusiveValues={['recommended']}
              options={[
                { value: 'recommended', label: tUrgent('recommended') },
                ...URGENT_OPTIONS.map((f) => ({ value: f, label: factorLabels[f] })),
              ]}
              placeholder={tUrgent('priorityFactors')}
              searchPlaceholder={tUrgent('searchFactors')}
            />
            </div>
          </div>

          <div className="space-y-4 -mx-6 px-6 pb-4 min-w-0">
            {products.map((product) => {
              const rec = product.recommendation;

              return (
                <div key={product.rfqItemId} className="border border-border rounded-lg bg-card overflow-hidden">
                  <div className="p-3 bg-muted/30 border-b border-border">
                    <div className="font-semibold text-sm sm:text-base text-foreground">{product.productName}</div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                      <span className="text-xs sm:text-sm text-muted-foreground">
                        {tProcurement('qty')}: <span className="font-medium text-foreground">{product.quantity.toLocaleString()}</span>
                      </span>
                      {rec && (
                        <span className="text-xs sm:text-sm text-muted-foreground">{rec.reason}</span>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[600px]">
                      <thead>
                        <tr className="bg-muted/10">
                          <th className="text-left px-3 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tProcurement('supplierName')}</th>
                          <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tProcurement('unitPrice')}</th>
                          <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tProcurement('effPrice')}</th>
                          <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tProcurement('discount')}</th>
                          <th className="text-left px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tProcurement('promo')}</th>
                          <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-b border-border">{tUrgent('expiryDate')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {product.suppliers.map((offer, ri) => {
                          const isRecommended = rec?.supplierId === offer.supplierId;
                          const expiry = offer.expiryDate ? getExpiryStatus(offer.expiryDate, locale) : null;
                          return (
                            <tr
                              key={offer.supplierId}
                              className={`border-b border-border last:border-b-0 transition-colors hover:bg-muted/10 ${ri % 2 === 1 ? 'bg-muted/5' : ''}`}
                            >
                              <td className={`px-3 py-2.5 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                                <div className="flex items-center gap-2">
                                  <div className="relative w-5 h-5 rounded-full overflow-hidden bg-primary/10 flex-shrink-0 flex items-center justify-center">
                                    <span className="text-[10px] font-bold leading-none text-primary">
                                      {offer.supplierName?.trim()?.[0]?.toUpperCase() ?? '?'}
                                    </span>
                                  </div>
                                  <div className="flex flex-col min-w-0 max-w-[180px] sm:max-w-[200px]">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-[12px] font-medium text-foreground truncate min-w-0" title={offer.supplierName}>{offer.supplierName}</span>
                                      {isRecommended && <CheckCircle size={12} className="text-success-foreground fill-success flex-shrink-0" strokeWidth={2.5} />}
                                    </div>
                                    {(offer.winners?.length ?? 0) > 0 && (
                                      <div className="flex flex-wrap gap-1 mt-0.5">
                                        {offer.winners.map((factor) => (
                                          <span key={factor} className="text-[9px] px-1 py-px rounded bg-muted font-medium text-muted-foreground leading-none">
                                            {tUrgent('bestPrefix')}{factorLabels[factor]}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                <div className="text-[12px] text-foreground tabular-nums">{formatCurrency(offer.unitPrice, preferredCurrency)}</div>
                              </td>
                              <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                <div className="text-[12px] font-bold tabular-nums text-foreground">{formatCurrency(offer.effectiveUnitCost, preferredCurrency)}</div>
                              </td>
                              <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                {offer.discountPercent > 0 ? (
                                  <span className="text-[12px] font-medium text-success tabular-nums">-{offer.discountPercent}%</span>
                                ) : (
                                  <span className="text-[12px] text-muted-foreground/30">&mdash;</span>
                                )}
                              </td>
                              <td className={`px-2 py-2.5 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                                {offer.promoQuantity && offer.freeUnits ? (
                                  <div className="text-[11px] text-foreground tabular-nums leading-tight">{tUrgent('buyGet', { buy: offer.promoQuantity, get: offer.freeUnits })}</div>
                                ) : (
                                  <span className="text-[12px] text-muted-foreground/30">&mdash;</span>
                                )}
                              </td>
                              <td className={`px-2 py-2.5 text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                {expiry ? (
                                  <div className="flex items-center justify-end gap-1.5">
                                    <span className={`w-1.5 h-1.5 rounded-full ${expiry.dot}`} />
                                    <span className={`text-[12px] tabular-nums ${expiry.color}`}>{expiry.label}</span>
                                  </div>
                                ) : (
                                  <span className="text-[12px] text-muted-foreground/30">&mdash;</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>

          {insights.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 -mx-6 px-6 pb-4">
              {insights.map((insight, idx) => {
                const Icon = TrendingUp;
                return (
                  <div key={idx} className="p-2.5 rounded-lg border border-border bg-muted/20">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Icon size={12} className="text-muted-foreground shrink-0" />
                        <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">{factorLabels[insight.type as PriorityFactor] ?? insight.type}</span>
                      </div>
                      <span className="text-xs sm:text-sm font-bold tabular-nums text-foreground shrink-0 pl-1">{insight.metric}</span>
                    </div>
                    <div className="text-xs sm:text-sm font-medium text-foreground mt-0.5">{insight.supplierName}</div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </FormSheet>
  );
}
