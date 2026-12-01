// @ts-nocheck
'use client';

import { useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Package, ShoppingCart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable } from '@/components/shared/DataTable';
import { RfqListSkeleton } from '@/components/shared/skeletons';
import { EmptyState } from '@/components/shared/EmptyState';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { ROUTES } from '@/constants/routes';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { usePurchaseOrders } from '@/hooks/usePurchaseOrders';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import { formatCurrency } from '@/lib/utils';
import { PURCHASE_ORDER_STATUS_LABELS } from '@/types/purchase-order';
import { columns } from './columns';

const STATUS_OPTIONS = Object.entries(PURCHASE_ORDER_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const PO_DATE_FIELD_OPTIONS = [
  { value: 'createdAt', labelKey: 'dateFieldCreatedAt' },
  { value: 'updatedAt', labelKey: 'dateFieldUpdatedAt' },
];

function PurchaseOrdersPage() {
  const router = useRouter();
  const t = useTranslations('purchaseOrders');
  const tFilters = useTranslations('filters');

  const {
    page, pageSize, debouncedSearch, sortBy, order,
    setPage, setPageSize, setSearch, setSortBy, setOrder,
  } = useRouteListState(20, 'createdAt', 'desc');

  const filters = useListFilters();

  const listParams = {
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    status: filters.filters.status || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  };

  const { data, isLoading, isFetching, isError, refetch } = usePurchaseOrders(listParams);

  const purchaseOrders = useMemo(() => data?.data ?? [], [data?.data]);
  const totalPages = data?.meta?.totalPages ?? 1;
  const totalItems = data?.meta?.total;

  const summaryStats = useMemo(() => [
    {
      label: t('totalPOs'),
      value: purchaseOrders.length,
      variant: 'text-foreground',
    },
    {
      label: t('pending'),
      value: purchaseOrders.filter((p) => p.status === 'PENDING').length,
      variant: 'text-info',
    },
    {
      label: t('delivered'),
      value: purchaseOrders.filter((p) => p.status === 'DELIVERED').length,
      variant: 'text-success',
    },
    {
      label: t('totalValue'),
      value: formatCurrency(
        purchaseOrders.reduce(
          (sum, po) =>
            sum +
            po.items.reduce(
              (s, item) => {
                const discount = item.quotationItem?.discountPercent ?? 0;
                return s + item.unitPrice * (1 - discount / 100) * item.quantity;
              },
              0,
            ),
          0,
        ),
        purchaseOrders.find((po) => po.items[0]?.currency)?.items[0]?.currency,
      ),
      variant: 'text-foreground',
    },
  ], [purchaseOrders, t]);

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: order === 'desc' }] : [];

  const handleSortingChange = useCallback(
    (next: SortingState) => {
      const s = next[0];
      setPage(1);
      if (!s) return;
      setSortBy(s.id);
      setOrder(s.desc ? 'desc' : 'asc');
    },
    [setPage, setSortBy, setOrder],
  );

  const dateFieldOptions = PO_DATE_FIELD_OPTIONS.map(({ value, labelKey }) => ({
    value,
    label: tFilters(labelKey),
  }));

  const handleApplyFilters = useCallback(() => {
    filters.apply(() => setPage(1));
  }, [filters, setPage]);

  const handleResetFilters = useCallback(() => {
    filters.reset(() => setPage(1));
  }, [filters, setPage]);

  const handleClearFilters = useCallback(() => {
    setSearch('');
    filters.clearFilters();
    setPage(1);
  }, [setSearch, filters, setPage]);

  if (isLoading) return <RfqListSkeleton />;

  const errorState = isError ? (
    <EmptyState
      icon={ShoppingCart}
      title={t('failedToLoadTitle')}
      description={t('errorDesc')}
      variant="error"
      cta={{ label: t('retry'), onClick: () => refetch() }}
    />
  ) : undefined;


  return (
    <MarketplaceAccessGuard>
      <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <PageHeader
          title={t('listTitle')}
          description={t('listDesc')}
        />

      {purchaseOrders.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          {summaryStats.map((stat) => (
            <div
              key={stat.label}
              className="bg-card rounded-card px-4 py-3"
            >
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                {stat.label}
              </p>
              <p className={`text-lg font-semibold ${stat.variant}`}>{stat.value}</p>
            </div>
          ))}
        </div>
      )}

      <DataTable
        fillHeight
        columns={columns}
        data={purchaseOrders}
        isLoading={isLoading || (isFetching && isError)}
        onRowClick={(po) => router.push(ROUTES.PURCHASE_ORDER_DETAIL(po.id))}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        mobileView="cards"
        mobileColumns={['poNumber', 'supplier', 'totalValue', 'status', 'createdAt']}
        filterOpen={filters.open}
        onFilterOpenChange={(open) => (open ? filters.openPopover() : filters.closePopover())}
        filterActiveCount={filters.activeCount}
        filterPanel={
          <FilterPopover
            onApply={handleApplyFilters}
            onReset={handleResetFilters}
          >
            <FilterSelectField
              label={tFilters('status')}
              value={filters.draft.status ?? ''}
              onChange={(v) => filters.setDraftField('status', v || undefined)}
              options={STATUS_OPTIONS}
              placeholder={tFilters('allStatuses')}
            />
            <DateRangeField
              dateFieldValue={filters.draft.dateField ?? 'createdAt'}
              onDateFieldChange={(v) => filters.setDraftField('dateField', v || undefined)}
              dateFieldOptions={dateFieldOptions}
              dateFieldLabel={tFilters('dateField')}
              range={{
                from: filters.draft.dateFrom,
                to: filters.draft.dateTo,
              }}
              onRangeChange={(range) => {
                filters.setDraftField('dateFrom', range.from);
                filters.setDraftField('dateTo', range.to);
              }}
            />
          </FilterPopover>
        }
        getRowActions={(po) => [
          {
            label: t('viewRFQ'),
            onClick: () => router.push(ROUTES.PROCUREMENT_DETAIL(po.rfqId)),
          },
        ]}
        meta={{ t }}
        hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
        onClearFilters={handleClearFilters}
        emptyState={
          errorState || (
            <EmptyState
              icon={Package}
              title={t('emptyTitle')}
              description={t('emptyDesc')}
              cta={{
                label: t('browseRfqs'),
                onClick: () => router.push(ROUTES.PROCUREMENT),
              }}
            />
          )
        }

      />

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          disabled={isLoading}
        />
      </div>
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}

export default PurchaseOrdersPage;