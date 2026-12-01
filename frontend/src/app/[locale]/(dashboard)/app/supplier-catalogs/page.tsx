'use client';
import { useState, useCallback, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, FileText, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable } from '@/components/shared/DataTable';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/shared/Button';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import { FilterPopover, FilterSelectField, DateRangeField } from '@/components/shared/FilterPopover';
import { useSupplierCatalogs } from '@/hooks/useSupplierCatalogs';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { useAuth } from '@/lib/auth';
import { ROUTES } from '@/constants/routes';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { ImportSupplierCatalogSheet } from '@/components/supplier-catalogs/ImportSupplierCatalogSheet';
import { createColumnHelper } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { SupplierCatalog } from '@/hooks/useSupplierCatalogs';

export default function SupplierCatalogsPage() {
  const router = useRouter();
  const t = useTranslations('catalogImports');
  const tSC = useTranslations('supplierCatalogs');
  const tFilters = useTranslations('filters');
  const { user, can } = useAuth();
  const { page, pageSize, debouncedSearch, sortBy, order, setPage, setPageSize, setSearch, setSortBy, setOrder } = useRouteListState(20, 'createdAt', 'desc');
  const filters = useListFilters();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const { data: ent } = useEntitlementCheck('catalog_import');

  const columnHelper = createColumnHelper<SupplierCatalog>();
  const STATUS_VARIANTS: Record<string, 'info' | 'warning' | 'success' | 'destructive'> = {
    PENDING: 'info', PROCESSING: 'warning', OCR_PROCESSING: 'info', CLASSIFYING: 'warning', REVIEW_REQUIRED: 'warning', COMPLETED: 'success', FAILED: 'destructive',
  };
  const columns = [
    columnHelper.accessor('name', { header: tSC('catalog'), cell: (info) => <span className="font-medium">{info.getValue()}</span> }),
    columnHelper.accessor('sourceType', { header: tSC('source'), cell: (info) => info.getValue() }),
    columnHelper.accessor('status', { header: tSC('status'), cell: (info) => <StatusBadge variant={STATUS_VARIANTS[info.getValue()] ?? 'info'} label={info.getValue()} /> }),
    columnHelper.accessor('_count', { header: tSC('products'), cell: (info) => (info.getValue() as {products:number} | undefined)?.products ?? '—' }),
    columnHelper.accessor('createdAt', { header: tSC('created'), cell: (info) => new Date(info.getValue()).toLocaleDateString() }),
  ];

  const STATUS_OPTIONS = [
    { value: 'PENDING', label: tSC('statusPending') },
    { value: 'OCR_PROCESSING', label: tSC('statusOcrProcessing') },
    { value: 'CLASSIFYING', label: tSC('statusClassifying') },
    { value: 'REVIEW_REQUIRED', label: tSC('statusReviewRequired') },
    { value: 'COMPLETED', label: tSC('statusCompleted') },
    { value: 'FAILED', label: tSC('statusFailed') },
  ];

  useEffect(() => { if (user?.organization?.type && user.organization.type !== 'SUPPLIER') router.replace(ROUTES.DASHBOARD); }, [user, router]);

  const handleImport = () => { if (ent && (!ent.allowed || ent.limitReached)) { setPaywallOpen(true); return; } setSheetOpen(true); };

  const listParams = useMemo(() => ({ page, limit: pageSize, sortBy, order, search: debouncedSearch || undefined, status: filters.filters.status || undefined, dateField: filters.filters.dateField || undefined, dateFrom: filters.filters.dateFrom || undefined, dateTo: filters.filters.dateTo || undefined }), [page, pageSize, sortBy, order, debouncedSearch, filters.filters]);

  const {
    data,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useSupplierCatalogs(listParams as Record<string, unknown>);

  const totalPages = (data?.meta as { totalPages?: number } | undefined)?.totalPages ?? 1;
  const totalItems = (data?.meta as { total?: number } | undefined)?.total;

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: order === 'desc' }] : [];
  const handleSortingChange = useCallback((next: SortingState) => {
    const s = next[0]; setPage(1); if (!s) return; setSortBy(s.id); setOrder(s.desc ? 'desc' : 'asc');
  }, [setPage, setSortBy, setOrder]);

  const handleApplyFilters = useCallback(() => { filters.apply(()=>setPage(1)); }, [filters, setPage]);
  const handleResetFilters = useCallback(() => { filters.reset(()=>setPage(1)); }, [filters, setPage]);
  const handleClearFilters = useCallback(() => { setSearch(''); filters.clearFilters(); setPage(1); }, [setSearch, filters, setPage]);

  if (user?.organization?.type !== 'SUPPLIER') return null;

  return (
    <MarketplaceAccessGuard>
      <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <PageHeader title={tSC('title')} description={tSC('description')} breadcrumb={[{ label: tSC('title') }]} actions={can('catalog.create') ? <Button variant="primary" size="sm" leftIcon={<Plus size={15}/>} onClick={handleImport}>{tSC('importCatalog')}</Button> : undefined} />
        <DataTable
          fillHeight
          columns={columns as never}
          data={data?.data ?? []}
          isLoading={isLoading || (isFetching && isError)}
          onRowClick={(row: SupplierCatalog) => router.push(ROUTES.SUPPLIER_CATALOG_DETAIL(row.id))}
          manualSorting sorting={sorting} onSortingChange={handleSortingChange}
          hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
          onClearFilters={handleClearFilters}
          filterOpen={filters.open}
          onFilterOpenChange={(open) => open ? filters.openPopover() : filters.closePopover()}
          filterActiveCount={filters.activeCount}
          filterPanel={<FilterPopover onApply={handleApplyFilters} onReset={handleResetFilters}>
            <FilterSelectField label={tFilters('status')} value={filters.draft.status ?? ''} onChange={(v)=>filters.setDraftField('status', v||undefined)} options={STATUS_OPTIONS} placeholder={t('allStatuses')} />
            <DateRangeField dateFieldValue={filters.draft.dateField ?? 'createdAt'} onDateFieldChange={(v)=>filters.setDraftField('dateField', v||undefined)} dateFieldOptions={[{value:'createdAt',label:tFilters('dateFieldCreatedAt')},{value:'updatedAt',label:tFilters('dateFieldUpdatedAt')}]} dateFieldLabel={tFilters('dateField')} range={{from: filters.draft.dateFrom, to: filters.draft.dateTo}} onRangeChange={(range)=>{filters.setDraftField('dateFrom',range.from); filters.setDraftField('dateTo',range.to);}} />
          </FilterPopover>}
          emptyState={isError ? <EmptyState icon={Upload} title={t('failedToLoad')} description={t('failedToLoadDesc')} variant="error" cta={{label:t('retry'), onClick:()=>refetch()}} /> : <EmptyState icon={FileText} title={tSC('noCatalogsTitle')} description={tSC('noCatalogsDesc')} cta={can('catalog.create') ? {label:tSC('importCatalog'), onClick: handleImport} : undefined} />}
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
        <ImportSupplierCatalogSheet isOpen={sheetOpen} onClose={()=>setSheetOpen(false)} />
        <PaywallModal isOpen={paywallOpen} onClose={()=>setPaywallOpen(false)} feature="catalog_import" intent="create" />
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
