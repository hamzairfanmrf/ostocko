'use client';
import { useMemo, useState } from 'react';
import { PiggyBank } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { KpiCard } from '@/components/shared/KpiCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { useFormatters } from '@/hooks/useFormatters';
import { useSavingsReport } from '@/hooks/useSourcing';

const PERIODS = [3, 6, 12] as const;

function isoDaysAgo(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.toISOString().slice(0, 10);
}

export default function SavingsPage() {
  const t = useTranslations('savings');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { formatCurrency } = useFormatters();
  const [months, setMonths] = useState<(typeof PERIODS)[number]>(12);
  const from = useMemo(() => isoDaysAgo(months), [months]);
  const { data, isLoading, isError, refetch } = useSavingsReport(from);

  const money = (v: number) => formatCurrency(v, data?.currency);
  const signed = (v: number) => (v < 0 ? `−${money(Math.abs(v))}` : money(v));
  const maxSpend = Math.max(1, ...(data?.byMonth ?? []).map((m) => m.spend));
  const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });

  return (
    <MarketplaceAccessGuard>
      <PageContainer>
        <PageHeader
          title={t('title')}
          description={t('description')}
          breadcrumb={[{ label: t('title') }]}
          actions={
            <div className="flex items-center rounded-md border border-border overflow-hidden text-xs">
              {PERIODS.map((p) => (
                <button key={p} type="button" onClick={() => setMonths(p)} className={`px-3 py-2 transition-colors ${months === p ? 'bg-muted text-foreground font-medium' : 'text-muted-foreground hover:text-foreground'}`}>
                  {t('periodMonths', { count: p })}
                </button>
              ))}
            </div>
          }
        />

        {isLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 rounded-lg bg-muted animate-pulse" />)}</div>
        ) : isError || !data ? (
          <EmptyState icon={PiggyBank} title={t('failedToLoad')} variant="error" cta={{ label: tCommon('tryAgain'), onClick: () => refetch() }} />
        ) : data.totals.awardedLines === 0 && data.priceChecks.count === 0 ? (
          <EmptyState icon={PiggyBank} title={t('emptyTitle')} description={t('emptyDesc')} cta={{ label: t('emptyCta'), href: '/app/price-checks' }} />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-2">
              <KpiCard title={t('kpiSaved')} value={signed(data.totals.savedVsAverage)} iconColor="primary" />
              <KpiCard title={t('kpiSavedPercent')} value={data.totals.savedPercent != null ? `${data.totals.savedPercent.toLocaleString(locale)} %` : '—'} iconColor="primary" />
              <KpiCard title={t('kpiSpend')} value={money(data.totals.spend)} iconColor="info" />
              <KpiCard title={t('kpiVsHighest')} value={signed(data.totals.savedVsHighest)} iconColor="info" />
            </div>
            <p className="text-xs text-muted-foreground mb-6">{t('method', { comparable: data.totals.comparableLines, total: data.totals.awardedLines })}</p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
              <Card>
                <CardHeader title={t('byMonth')} />
                <CardContent>
                  {data.byMonth.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('noAwards')}</p>
                  ) : (
                    <ul className="space-y-3">
                      {data.byMonth.map((m) => (
                        <li key={m.month}>
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="text-foreground">{monthLabel(m.month)}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {money(m.spend)}
                              {m.savedVsAverage !== 0 && <span className={m.savedVsAverage > 0 ? 'text-success' : 'text-destructive'}> · {signed(m.savedVsAverage)}</span>}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (m.spend / maxSpend) * 100)}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader title={t('bySupplier')} />
                <CardContent className="p-0">
                  {data.bySupplier.length === 0 ? (
                    <p className="text-sm text-muted-foreground p-4">{t('noAwards')}</p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs text-muted-foreground">
                          <th className="px-4 py-2.5 font-medium">{t('colSupplier')}</th>
                          <th className="px-4 py-2.5 font-medium text-right">{t('colLines')}</th>
                          <th className="px-4 py-2.5 font-medium text-right">{t('colSpend')}</th>
                          <th className="px-4 py-2.5 font-medium text-right">{t('colSaved')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.bySupplier.map((s) => (
                          <tr key={s.supplierName} className="border-b border-border last:border-0">
                            <td className="px-4 py-2.5 text-foreground">{s.supplierName}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{s.lines}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">{money(s.spend)}</td>
                            <td className={`px-4 py-2.5 text-right tabular-nums whitespace-nowrap ${s.savedVsAverage > 0 ? 'text-success' : s.savedVsAverage < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>{s.savedVsAverage === 0 ? '—' : signed(s.savedVsAverage)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader title={t('priceChecksTitle')} subtitle={t('priceChecksSubtitle')} action={<Link href="/app/price-checks" className="text-xs text-primary hover:underline">{t('openPriceChecks')}</Link>} />
              <CardContent>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div><p className="text-xs text-muted-foreground">{t('pcCount')}</p><p className="text-lg font-semibold tabular-nums">{data.priceChecks.count}</p></div>
                  <div><p className="text-xs text-muted-foreground">{t('pcChecked')}</p><p className="text-lg font-semibold tabular-nums">{money(data.priceChecks.checkedSpend)}</p></div>
                  <div><p className="text-xs text-muted-foreground">{t('pcPotential')}</p><p className="text-lg font-semibold tabular-nums text-success">{money(data.priceChecks.potentialSavings)}</p></div>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
