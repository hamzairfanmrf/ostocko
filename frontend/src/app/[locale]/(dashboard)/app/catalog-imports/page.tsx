'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, FileText, Plus } from 'lucide-react';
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
import { Button } from '@/components/shared/Button';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import { useCatalogImports } from '@/hooks/useCatalogImports';
import { ROUTES } from '@/constants/routes';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { useAuth } from '@/lib/auth';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import { PaywallModal } from '@/components/billing/PaywallModal';
import type { CatalogImport } from '@/hooks/useCatalogImports';
import { ImportCatalogSheet } from '@/components/catalog-imports/ImportCatalogSheet';

import { columns } from './columns';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'OCR_PROCESSING', label: 'OCR Processing' },
  { value: 'CLASSIFYING', label: 'Classifying' },
  { value: 'REVIEW_REQUIRED', label: 'Review Required' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'FAILED', label: 'Failed' },
];

export default function CatalogImportsPage() {
  const router = useRouter();
  const t = useTranslations('catalogImports');
  const tFilters = useTranslations('filters');
  const { user, can } = useAuth();

  const {
    page, pageSize, debouncedSearch, sortBy, order,
    setPage, setPageSize, setSearch, setSortBy, setOrder,
  } = useRouteListState(20, 'createdAt', 'desc');

  const filters = useListFilters();
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);

  const { data: entitlementCheck } = useEntitlementCheck('catalog_import');

  const handleImportClick = () => {
    if (entitlementCheck && (!entitlementCheck.allowed || entitlementCheck.limitReached)) {
      setPaywallOpen(true);
      return;
    }
    setImportSheetOpen(true);
  };

  const listParams = useMemo(() => ({
    page, limit: pageSize, sortBy, order,
    search: debouncedSearch || undefined,
    status: filters.filters.status || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  }), [page, pageSize, sortBy, order, debouncedSearch, filters.filters]);

  const {
    data, isLoading, isFetching, isError, refetch,
  } = useCatalogImports(listParams as Record<string, unknown>);

  const totalPages = data?.meta?.totalPages ?? 1;
  const totalItems = data?.meta?.total;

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
    (row: CatalogImport) => {
      router.push(ROUTES.CATALOG_IMPORT_DETAIL(row.id));
    },
    [router],
  );

  // Suppliers do not have access to catalog imports
  useEffect(() => {
    if (user?.organization?.type === 'SUPPLIER') {
      router.replace(ROUTES.DASHBOARD);
    }
  }, [user, router]);

  if (user?.organization?.type === 'SUPPLIER') return null;

  const errorState = isError ? (
    <EmptyState
      icon={Upload}
      title={t('failedToLoad')}
      description={t('failedToLoadDesc')}
      variant="error"
      cta={{ label: t('retry'), onClick: () => refetch() }}
    />
  ) : undefined;

  return (
    <MarketplaceAccessGuard>
      <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <PageHeader
          title={t('title')}
          description={t('description')}
        breadcrumb={[{ label: t('title') }]}
        actions={
          can('catalog.create') ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus size={15} />}
              onClick={handleImportClick}
            >
              Import Catalog
            </Button>
          ) : undefined
        }
      />

        <>
          <DataTable
            fillHeight
            columns={columns}
            data={data?.data ?? []}
            isLoading={isLoading || (isFetching && isError)}
            onRowClick={handleRowClick}
            manualSorting
            sorting={sorting}
            onSortingChange={handleSortingChange}
            meta={{ t }}
            hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
            onClearFilters={handleClearFilters}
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
                  placeholder={t('allStatuses')}
                />
                <DateRangeField
                  dateFieldValue={filters.draft.dateField ?? 'createdAt'}
                  onDateFieldChange={(v) => filters.setDraftField('dateField', v || undefined)}
                  dateFieldOptions={[
                    { value: 'createdAt', label: tFilters('dateFieldCreatedAt') },
                    { value: 'updatedAt', label: tFilters('dateFieldUpdatedAt') },
                  ]}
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
            emptyState={
              errorState || (
                <EmptyState
                  icon={FileText}
                  title={t('noImports')}
                  description={t('noImportsDesc')}
                  cta={can('catalog.create') ? {
                    label: t('importCatalog'),
                    onClick: handleImportClick,
                  } : undefined}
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
        </>

      <ImportCatalogSheet
        isOpen={importSheetOpen}
        onClose={() => setImportSheetOpen(false)}
      />

      <PaywallModal
        isOpen={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        feature="catalog_import"
        intent="create"
      />
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
