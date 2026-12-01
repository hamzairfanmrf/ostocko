'use client';
import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Send } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { KpiCard } from '@/components/shared/KpiCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { useFormatters } from '@/hooks/useFormatters';
import { Link, useRouter } from '@/i18n/routing';
import { Button } from '@/components/shared/Button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useAuth } from '@/lib/auth';
import { useCreateRfqFromPriceCheck, usePriceCheck, type PriceCheckLine, type PriceCheckLineStatus } from '@/hooks/useSourcing';

type Filter = 'ALL' | PriceCheckLineStatus;

const STATUS_VARIANT: Record<PriceCheckLineStatus, 'success' | 'info' | 'warning' | 'muted'> = {
  CHEAPER: 'success',
  BEST_PRICE: 'info',
  NO_CURRENT_PRICE: 'warning',
  NO_MATCH: 'muted',
};

export default function PriceCheckDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('priceChecks');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { formatCurrency } = useFormatters();
  const { data, isLoading, isError, refetch } = usePriceCheck(id);
  const [filter, setFilter] = useState<Filter>('ALL');
  const router = useRouter();
  const { can } = useAuth();
  const [includeUnmatched, setIncludeUnmatched] = useState(false);
  const { mutate: createRfq, isPending: isCreatingRfq } = useCreateRfqFromPriceCheck(id);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { ALL: 0, CHEAPER: 0, BEST_PRICE: 0, NO_CURRENT_PRICE: 0, NO_MATCH: 0 };
    for (const l of data?.lines ?? []) { c.ALL++; c[l.status]++; }
    return c;
  }, [data]);

  const lines = useMemo(
    () => (data?.lines ?? []).filter((l) => filter === 'ALL' || l.status === filter).sort((a, b) => b.savings - a.savings || a.rowNumber - b.rowNumber),
    [data, filter],
  );

  const money = (v: number) => formatCurrency(v, data?.currency);
  const statusLabel = (s: PriceCheckLineStatus) =>
    t(s === 'CHEAPER' ? 'statusCheaper' : s === 'BEST_PRICE' ? 'statusBestPrice' : s === 'NO_CURRENT_PRICE' ? 'statusNoCurrentPrice' : 'statusNoMatch');

  return (
    <MarketplaceAccessGuard>
      <PageContainer>
        <PageHeader
          title={data?.name ?? t('title')}
          description={data ? t('detailSubtitle', { date: new Date(data.createdAt).toLocaleDateString(locale), lines: data.lineCount }) : undefined}
          breadcrumb={[{ label: t('title'), href: '/app/price-checks' }, { label: data?.name ?? '…' }]}
          backHref="/app/price-checks"
        />

        {isLoading ? (
          <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />)}</div>
        ) : isError || !data ? (
          <EmptyState icon={FileSpreadsheet} title={t('failedToLoad')} variant="error" cta={{ label: tCommon('tryAgain'), onClick: () => refetch() }} />
        ) : data.status === 'PROCESSING' ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-card px-6 py-16 text-center">
            <LoadingSpinner size="lg" />
            <p className="text-sm font-medium text-foreground">{t('processingTitle')}</p>
            <p className="text-xs text-muted-foreground max-w-md">{t('processingDesc')}</p>
          </div>
        ) : data.status === 'FAILED' ? (
          <EmptyState icon={FileSpreadsheet} title={t('failedTitle')} description={data.errorMessage ?? undefined} variant="error" cta={{ label: t('tryAnotherFile'), href: '/app/price-checks' }} />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
              <KpiCard title={t('kpiSavings')} value={money(data.potentialSavings)} iconColor="primary" />
              <KpiCard title={t('kpiCurrent')} value={money(data.currentTotal)} iconColor="info" />
              <KpiCard title={t('kpiBest')} value={money(data.bestTotal)} iconColor="info" />
              <KpiCard title={t('kpiMatched')} value={`${data.matchedCount} / ${data.lineCount}`} iconColor="warning" />
            </div>
            <p className="text-xs text-muted-foreground -mt-3 mb-6">{t('totalsNote')}</p>

            {data.supplierPlan.length > 0 && (
              <Card className="mb-6">
                <CardHeader title={t('planTitle')} subtitle={t('planSubtitle')} />
                <CardContent className="p-0">
                  <ul className="divide-y divide-border">
                    {data.supplierPlan.map((s) => (
                      <li key={s.supplierId} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{s.supplierName}</p>
                          <p className="text-xs text-muted-foreground">{t('planLines', { count: s.lineCount })}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium tabular-nums">{money(s.subtotal)}</p>
                          {s.minOrderAmount == null ? (
                            <p className="text-xs text-muted-foreground">{t('planNoMinimum')}</p>
                          ) : s.shortfall > 0 ? (
                            <p className="text-xs text-warning inline-flex items-center gap-1"><AlertTriangle size={12} />{t('planShortfall', { amount: money(s.shortfall), minimum: money(s.minOrderAmount) })}</p>
                          ) : (
                            <p className="text-xs text-success inline-flex items-center gap-1"><CheckCircle2 size={12} />{t('planMinimumMet', { minimum: money(s.minOrderAmount) })}</p>
                          )}
                        </div>
                        {s.topUps.length > 0 && (
                          <div className="basis-full rounded-md bg-muted/50 px-3 py-2 mt-1">
                            <p className="text-xs font-medium text-foreground">{s.topUpsReachMinimum ? t('topUpsTitle') : t('topUpsTitlePartial')}</p>
                            <ul className="mt-1 space-y-0.5">
                              {s.topUps.map((u) => (
                                <li key={u.rowNumber} className="flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground tabular-nums">
                                  <span>{u.quantity} × {u.name}</span>
                                  <span>+{money(u.lineTotal)} · {u.extraCost > 0 ? t('topUpExtra', { amount: money(u.extraCost) }) : t('topUpNoExtra')}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {can('rfq.create') && (counts.CHEAPER + counts.NO_CURRENT_PRICE + counts.NO_MATCH > 0) && (
              <Card className="mb-6">
                <CardContent>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{t('rfqTitle')}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{t('rfqDesc')}</p>
                      {counts.NO_MATCH > 0 && !data.rfqId && (
                        <label className="mt-2 flex items-center gap-2 text-xs text-foreground">
                          <input type="checkbox" className="rounded" checked={includeUnmatched} onChange={(e) => setIncludeUnmatched(e.target.checked)} />
                          {t('rfqIncludeUnmatched', { count: counts.NO_MATCH })}
                        </label>
                      )}
                    </div>
                    {data.rfqId ? (
                      <Link href={`/app/procurement/${data.rfqId}`} className="text-sm font-medium text-primary hover:underline">{t('rfqOpen')}</Link>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Send size={15} />}
                        isLoading={isCreatingRfq}
                        disabled={counts.CHEAPER + counts.NO_CURRENT_PRICE === 0 && !includeUnmatched}
                        onClick={() => createRfq(includeUnmatched, { onSuccess: (r) => r && router.push(`/app/procurement/${r.rfqId}`) })}
                      >
                        {t('rfqCreate')}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader
                title={t('linesTitle')}
                action={
                  <div className="flex flex-wrap gap-1.5">
                    {(['ALL', 'CHEAPER', 'BEST_PRICE', 'NO_CURRENT_PRICE', 'NO_MATCH'] as Filter[]).filter((f) => f === 'ALL' || counts[f] > 0).map((f) => (
                      <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${filter === f ? 'border-primary bg-primary/10 text-foreground font-medium' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                        {f === 'ALL' ? t('filterAll') : statusLabel(f)} · {counts[f]}
                      </button>
                    ))}
                  </div>
                }
              />
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="px-4 py-2.5 font-medium">{t('colProduct')}</th>
                        <th className="px-4 py-2.5 font-medium text-right">{t('colQty')}</th>
                        <th className="px-4 py-2.5 font-medium text-right">{t('colYourPrice')}</th>
                        <th className="px-4 py-2.5 font-medium">{t('colBestOffer')}</th>
                        <th className="px-4 py-2.5 font-medium text-right">{t('colSavings')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((l) => <LineRow key={`${l.rowNumber}-${l.name}`} line={l} money={money} statusLabel={statusLabel} />)}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
            <p className="text-xs text-muted-foreground mt-3">{t('matchingNote')}</p>
          </>
        )}
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}

function LineRow({ line, money, statusLabel }: { line: PriceCheckLine; money: (v: number) => string; statusLabel: (s: PriceCheckLineStatus) => string }) {
  const t = useTranslations('priceChecks');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const best = line.offers[0];
  const others = line.offers.slice(1);
  return (
    <>
      <tr className="border-b border-border last:border-0 align-top">
        <td className="px-4 py-3">
          <p className="font-medium text-foreground">{line.name}</p>
          <div className="mt-1"><StatusBadge variant={STATUS_VARIANT[line.status]} label={statusLabel(line.status)} /></div>
        </td>
        <td className="px-4 py-3 text-right tabular-nums">{line.quantity}</td>
        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{line.currentPrice != null ? money(line.currentPrice) : '—'}</td>
        <td className="px-4 py-3">
          {best ? (
            <div>
              <p className="tabular-nums whitespace-nowrap"><span className="font-medium text-foreground">{money(best.effectiveUnitPrice)}</span> <span className="text-muted-foreground">· {best.supplierName}</span></p>
              <p className="text-xs text-muted-foreground">
                {best.productName}
                {best.confidence === 'MEDIUM' && <span className="text-warning"> · {t('verifyMatch')}</span>}
                {best.isClearance && <span className="text-primary"> · {t('clearanceTag')}</span>}
                {best.expiryDate && <span> · {t('expires', { date: new Date(best.expiryDate).toLocaleDateString(locale) })}</span>}
              </p>
              {others.length > 0 && (
                <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs text-primary hover:underline mt-1">
                  {open ? t('hideOffers') : t('moreOffers', { count: others.length })}
                </button>
              )}
              {open && (
                <ul className="mt-1.5 space-y-1">
                  {others.map((o) => (
                    <li key={o.productId} className="text-xs text-muted-foreground tabular-nums">
                      <span className="text-foreground">{money(o.effectiveUnitPrice)}</span> · {o.supplierName} — {o.productName}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </td>
        <td className={`px-4 py-3 text-right tabular-nums whitespace-nowrap font-medium ${line.savings > 0 ? 'text-success' : 'text-muted-foreground'}`}>
          {line.savings > 0 ? <>{money(line.savings)}{line.savingsPercent != null && <span className="block text-xs font-normal">−{line.savingsPercent}%</span>}</> : '—'}
        </td>
      </tr>
    </>
  );
}
