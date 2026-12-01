'use client';
import { useState } from 'react';
import { Clock, Tag } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { Pagination } from '@/components/shared/Pagination';
import { SearchInput } from '@/components/shared/SearchInput';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { useFormatters } from '@/hooks/useFormatters';
import { useDebounce } from '@/hooks/useDebounce';
import { useDeals } from '@/hooks/useSourcing';

type Sort = 'expiry' | 'price' | 'newest';

export default function DealsPage() {
  const t = useTranslations('deals');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { formatCurrency } = useFormatters();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('expiry');
  const debounced = useDebounce(search, 300);
  const { data, isLoading, isError, refetch } = useDeals({ page, search: debounced.trim() || undefined, sort });
  const deals = data?.data ?? [];

  return (
    <MarketplaceAccessGuard>
      <PageContainer>
        <PageHeader title={t('title')} description={t('description')} breadcrumb={[{ label: t('title') }]} />

        <div className="flex flex-wrap items-center gap-2 mb-4">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder={t('searchPlaceholder')} className="flex-1 min-w-[200px] max-w-sm" />
          <div className="flex items-center rounded-md border border-border overflow-hidden text-xs ml-auto">
            {(['expiry', 'price', 'newest'] as Sort[]).map((s) => (
              <button key={s} type="button" onClick={() => { setSort(s); setPage(1); }} className={`px-3 py-2 transition-colors ${sort === s ? 'bg-muted text-foreground font-medium' : 'text-muted-foreground hover:text-foreground'}`}>
                {t(s === 'expiry' ? 'sortExpiry' : s === 'price' ? 'sortPrice' : 'sortNewest')}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-36 rounded-lg bg-muted animate-pulse" />)}</div>
        ) : isError ? (
          <EmptyState icon={Tag} title={t('failedToLoad')} variant="error" cta={{ label: tCommon('tryAgain'), onClick: () => refetch() }} />
        ) : deals.length === 0 ? (
          <EmptyState icon={Tag} title={t('emptyTitle')} description={t('emptyDesc')} />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {deals.map((d) => (
                <div key={d.id} className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{d.productName}</p>
                      {d.manufacturer && <p className="text-xs text-muted-foreground truncate">{d.manufacturer}</p>}
                    </div>
                    <span className="shrink-0 rounded-full bg-success/10 text-success text-xs font-semibold px-2 py-0.5">−{d.discountPercent}%</span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-semibold text-foreground tabular-nums">{formatCurrency(d.clearancePrice, d.currency)}</span>
                    <span className="text-sm text-muted-foreground line-through tabular-nums">{formatCurrency(d.unitPrice, d.currency)}</span>
                  </div>
                  <p className={`text-xs inline-flex items-center gap-1 ${d.daysToExpiry <= 90 ? 'text-warning' : 'text-muted-foreground'}`}>
                    <Clock size={12} />
                    {t('expiresIn', { days: d.daysToExpiry, date: new Date(d.expiryDate).toLocaleDateString(locale) })}
                  </p>
                  <div className="mt-auto pt-3 border-t border-border text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <Link href={`/app/organizations/${d.supplierId}`} className="font-medium text-foreground hover:underline truncate">{d.supplierName}</Link>
                    <span>
                      {d.supplierMinOrderAmount != null ? t('minOrder', { amount: formatCurrency(d.supplierMinOrderAmount, d.currency) }) : t('noMinOrder')}
                      {d.quantity != null && d.quantity > 0 && <> · {t('inStock', { count: d.quantity })}</>}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {(data?.meta?.totalPages ?? 1) > 1 && (
              <div className="pt-4">
                <Pagination currentPage={page} totalPages={data?.meta?.totalPages ?? 1} pageSize={24} totalItems={data?.meta?.total} onPageChange={setPage} />
              </div>
            )}
          </>
        )}
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
