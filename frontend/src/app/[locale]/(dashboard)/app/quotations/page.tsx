'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { ROUTES } from '@/constants/routes';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { useQuotations } from '@/hooks/useQuotations';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import type { Quotation } from '@/types/rfq';
import { QUOTATION_STATUS_LABELS } from '@/types/rfq';
import { useAuth } from '@/lib/auth';
import { columns } from './columns';

const QUOTATION_STATUS_OPTIONS = Object.entries(QUOTATION_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const QUOTATION_DATE_FIELD_OPTIONS = [
  { value: 'createdAt', labelKey: 'dateFieldCreatedAt' },
  { value: 'updatedAt', labelKey: 'dateFieldUpdatedAt' },
  { value: 'submittedAt', labelKey: 'dateFieldSubmittedAt' },
];

export default function QuotationsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const t = useTranslations('quotations');
  const tFilters = useTranslations('filters');
  const tCommon = useTranslations('common');
  const isPharmacy = user?.organization?.type === 'PHARMACY';

  const [isPaywallOpen, setIsPaywallOpen] = useState(false);

  const {
    page, pageSize, debouncedSearch, sortBy, order,
    setPage, setPageSize, setSearch, setSortBy, setOrder,
  } = useRouteListState(20, 'createdAt', 'desc');

  const filters = useListFilters();

  const { data, isLoading, isFetching, isError, error, refetch } = useQuotations({
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    organizationName: isPharmacy ? debouncedSearch || undefined : undefined,
    status: filters.filters.status || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });

  const totalPages = data?.meta?.totalPages ?? 1;
  const totalItems = data?.meta?.total;
  const entitlementMeta = data?.meta?.entitlement as { paginationLocked?: boolean } | undefined;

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

  const dateFieldOptions = QUOTATION_DATE_FIELD_OPTIONS.map(({ value, labelKey }) => ({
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

  const handleRowClick = useCallback(
    (row: Quotation) => {
      if (row.id) {
        router.push(ROUTES.QUOTATION_DETAIL(row.id));
      }
    },
    [router],
  );

  const getRowActions = useCallback(
    (row: Quotation) => {
      const actions = [];
      if (row.id) {
        actions.push({
          label: tCommon('viewDetails'),
          onClick: () => router.push(ROUTES.QUOTATION_DETAIL(row.id)),
        });
      }
      if (isPharmacy && row.rfq?.id) {
        actions.push({
          label: t('compareWithOthers'),
          onClick: () => router.push(ROUTES.PROCUREMENT_QUOTATIONS_COMPARE(row.rfq!.id)),
        });
      }
      return actions;
    },
    [router, tCommon, isPharmacy, t],
  );

  const errorState = isError ? (
    <EmptyState
      icon={FileText}
      title={t('failedToLoad')}
      description={(error as Error)?.message || t('failedToLoad')}
      variant="error"
      cta={{ label: t('retry'), onClick: () => refetch() }}
    />
  ) : undefined;

  return (
    <MarketplaceAccessGuard>
      <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <PageHeader title={t('title')} description={t('reviewAndCompare')} />

      <DataTable
        fillHeight
        columns={columns}
        data={data?.data ?? []}
        isLoading={isLoading || (isFetching && isError)}
        onRowClick={handleRowClick}
        getRowActions={getRowActions}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        mobileView="cards"
        mobileColumns={['supplier', 'rfq.title', 'status', 'items', 'submittedAt']}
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
              options={QUOTATION_STATUS_OPTIONS}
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

        meta={{ t, isPharmacy, router }}
        hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
        onClearFilters={handleClearFilters}
        emptyState={
          errorState || (
            <EmptyState
              icon={FileText}
              title={t('noQuotations')}
              description={
                isPharmacy ? t('noQuotationsPharmacy') : t('noQuotationsSupplier')
              }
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
          isLocked={entitlementMeta?.paginationLocked ?? false}
          onLockedPageClick={() => setIsPaywallOpen(true)}
        />
      </div>

      <PaywallModal
        isOpen={isPaywallOpen}
        onClose={() => setIsPaywallOpen(false)}
        feature="quotation"
        intent="list"
      />
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
