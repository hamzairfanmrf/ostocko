'use client';
import { useState, useCallback, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Package, Plus, LayoutGrid, List } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable } from '@/components/shared/DataTable';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/shared/Button';
import { FilterPopover, FilterSelectField, DateRangeField, FilterControl } from '@/components/shared/FilterPopover';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import { useSupplierProducts, useInfiniteSupplierProducts, useDeleteSupplierProduct, type SupplierProduct } from '@/hooks/useSupplierProducts';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { useAuth } from '@/lib/auth';
import { ROUTES } from '@/constants/routes';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { SupplierProductSheet } from '@/components/supplier-products/SupplierProductSheet';
import { SupplierProductCard } from '@/components/supplier-products/SupplierProductCard';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { createColumnHelper } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { CurrencyValue } from '@/components/shared/CurrencyValue';

export default function SupplierProductsPage() {
  const router = useRouter();
  const t = useTranslations('supplierProducts');
  const tCommon = useTranslations('common');
  const tFilters = useTranslations('filters');
  const { user, can } = useAuth();
  const { page, pageSize, debouncedSearch, sortBy, order, setPage, setPageSize, setSearch, setSortBy, setOrder } = useRouteListState(20, 'createdAt', 'desc');
  const filters = useListFilters();
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierProduct | null>(null);
  const [deleteItem, setDeleteItem] = useState<SupplierProduct | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const { data: entitlement } = useEntitlementCheck('supplier_products');

  const columnHelper = createColumnHelper<SupplierProduct>();
  const columns = [
    columnHelper.accessor('productName', { header: t('product'), cell: (info) => <span className="font-medium">{info.getValue()}</span> }),
    columnHelper.accessor('manufacturer', { header: t('manufacturer'), cell: (info) => info.getValue() || '—' }),
    columnHelper.accessor('unitPrice', { header: t('price'), cell: (info) => {
      const price = info.getValue();
      const row = info.row.original;
      if (price == null) return '—';
      return <CurrencyValue value={price} originalCurrency={row.currency ?? 'USD'} />;
    }}),
    columnHelper.accessor('quantity', { header: t('quantity'), cell: (info) => info.getValue() ?? '—' }),
    columnHelper.accessor('isActive', { header: t('visible'), cell: (info) => <StatusBadge variant={info.getValue() ? 'success' : 'warning'} label={info.getValue() ? tCommon('yes') : t('hidden')} /> }),
    columnHelper.accessor('createdAt', { header: t('created'), cell: (info) => new Date(info.getValue()).toLocaleDateString() }),
  ];

  useEffect(() => { if (user?.organization?.type && user.organization.type !== 'SUPPLIER') router.replace(ROUTES.DASHBOARD); }, [user, router]);

  const handleAdd = () => {
    if (entitlement && (!entitlement.allowed || entitlement.limitReached)) { setPaywallOpen(true); return; }
    setEditing(null); setSheetOpen(true);
  };
  const handleEdit = useCallback((p: SupplierProduct) => { setEditing(p); setSheetOpen(true); }, []);

  const listParams = useMemo(() => ({
    page, limit: pageSize, sortBy, order, search: debouncedSearch || undefined,
    isActive: filters.filters.isActive || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  }), [page, pageSize, sortBy, order, debouncedSearch, filters.filters]);

  const { data, isLoading, isFetching, isError, refetch } = useSupplierProducts(listParams as Record<string, unknown>);
  const { data: infiniteData, isLoading: infiniteLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteSupplierProducts({
    limit: 12,
    search: debouncedSearch || undefined,
    sortBy, order,
    isActive: filters.filters.isActive || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });
  const infiniteProducts = infiniteData?.pages.flatMap((p) => p.data) ?? [];

  const totalPages = (data?.meta as { totalPages?: number } | undefined)?.totalPages ?? 1;
  const totalItems = (data?.meta as { total?: number } | undefined)?.total;

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: order === 'desc' }] : [];
  const handleSortingChange = useCallback((next: SortingState) => {
    const s = next[0]; setPage(1); if (!s) return; setSortBy(s.id); setOrder(s.desc ? 'desc' : 'asc');
  }, [setPage, setSortBy, setOrder]);

  const handleApplyFilters = useCallback(() => { filters.apply(()=>setPage(1)); }, [filters, setPage]);
  const handleResetFilters = useCallback(() => { filters.reset(()=>setPage(1)); }, [filters, setPage]);
  const handleClearFilters = useCallback(() => { setSearch(''); filters.clearFilters(); setPage(1); }, [setSearch, filters, setPage]);

  const { mutate: deleteProduct, isPending: isDeleting } = useDeleteSupplierProduct();

  if (user?.organization?.type !== 'SUPPLIER') return null;

  return (
    <MarketplaceAccessGuard>
      <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <PageHeader
          title={t('title')}
          description={t('description')}
          breadcrumb={[{ label: t('title') }]}
          actions={
            can('catalog.create') ? (
              <Button variant="primary" size="sm" leftIcon={<Plus size={15} />} onClick={handleAdd}>
                {t('addProduct')}
              </Button>
            ) : undefined
          }
        />

        {/* Toolbar outside datatable — [filter][grid switch] */}
        <div className="flex items-center justify-end gap-2 mb-3">
          <FilterControl open={filters.open} onOpenChange={(open) => open ? filters.openPopover() : filters.closePopover()} activeCount={filters.activeCount}>
            <FilterPopover onApply={handleApplyFilters} onReset={handleResetFilters}>
              <FilterSelectField label={t('visible')} value={filters.draft.isActive ?? ''} onChange={(v)=>filters.setDraftField('isActive', v||undefined)} options={[{value:'true',label:t('visible')},{value:'false',label:t('hidden')}]} placeholder={t('all')} />
              <DateRangeField dateFieldValue={filters.draft.dateField ?? 'createdAt'} onDateFieldChange={(v)=>filters.setDraftField('dateField', v||undefined)} dateFieldOptions={[{value:'createdAt',label:tFilters('dateFieldCreatedAt')},{value:'updatedAt',label:tFilters('dateFieldUpdatedAt')}]} dateFieldLabel={tFilters('dateField')} range={{from: filters.draft.dateFrom, to: filters.draft.dateTo}} onRangeChange={(range)=>{filters.setDraftField('dateFrom',range.from); filters.setDraftField('dateTo',range.to);}} />
            </FilterPopover>
          </FilterControl>
          <div className="flex items-center rounded-md border border-border overflow-hidden shrink-0 bg-card">
            <button type="button" aria-label="List view" onClick={() => setViewMode('list')} className={`p-2 transition-colors ${viewMode === 'list' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
              <List size={16} />
            </button>
            <button type="button" aria-label="Grid view" onClick={() => setViewMode('grid')} className={`p-2 transition-colors ${viewMode === 'grid' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
              <LayoutGrid size={16} />
            </button>
          </div>
        </div>

        {viewMode === 'list' ? (
          <>
            <DataTable
              fillHeight
              columns={columns as never}
              data={data?.data ?? []}
              isLoading={isLoading || (isFetching && isError)}
              manualSorting
              sorting={sorting}
              onSortingChange={handleSortingChange}
              getRowActions={can('catalog.update') ? (row: SupplierProduct) => [{ label: tCommon('edit'), onClick: () => { setEditing(row); setSheetOpen(true); } }, { label: tCommon('delete'), onClick: () => setDeleteItem(row), destructive: true as const }] : undefined}
              hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
              onClearFilters={handleClearFilters}
              emptyState={isError ? <EmptyState icon={Package} title={t('failedToLoad')} description={t('failedToLoadDesc')} variant="error" cta={{ label: tCommon('tryAgain'), onClick: () => refetch() }} /> : <EmptyState icon={Package} title={t('noProductsTitle')} description={t('noProductsDesc')} cta={can('catalog.create') ? { label: t('addProduct'), onClick: handleAdd } : undefined} />}
            />
            <div className="shrink-0 pt-4">
              <Pagination currentPage={page} totalPages={totalPages} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} onPageSizeChange={setPageSize} disabled={isLoading} />
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto min-h-0">
            {infiniteLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="rounded-lg border border-border overflow-hidden animate-pulse flex flex-row">
                    <div className="w-24 sm:w-28 bg-muted shrink-0" />
                    <div className="p-3 space-y-3 flex-1">
                      <div className="h-4 w-2/3 bg-muted rounded" />
                      <div className="h-3 w-1/2 bg-muted rounded" />
                      <div className="h-3 w-full bg-muted rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : infiniteProducts.length === 0 ? (
              isError ? <EmptyState icon={Package} title={t('failedToLoad')} description={t('failedToLoadDesc')} variant="error" cta={{ label: tCommon('tryAgain'), onClick: () => refetch() }} /> : <EmptyState icon={Package} title={t('noProductsTitle')} description={t('noProductsDesc')} cta={can('catalog.create') ? { label: t('addProduct'), onClick: handleAdd } : undefined} />
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {infiniteProducts.map((p) => (
                    <SupplierProductCard key={p.id} product={p} onEdit={can('catalog.update') ? handleEdit : undefined} onDelete={can('catalog.update') ? setDeleteItem : undefined} />
                  ))}
                </div>
                <div className="flex flex-col items-center mt-6 gap-2">
                  {hasNextPage ? (
                    <Button variant="outline" size="sm" onClick={() => fetchNextPage()} isLoading={isFetchingNextPage}>{t('loadMore')}</Button>
                  ) : (
                    <p className="text-xs text-muted-foreground py-2">{t('reachedEnd')}</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        <SupplierProductSheet product={editing} isOpen={sheetOpen} onClose={() => { setSheetOpen(false); setEditing(null); }} />
        <ConfirmDialog isOpen={!!deleteItem} onClose={() => setDeleteItem(null)} onConfirm={() => deleteItem && deleteProduct(deleteItem.id, { onSuccess: () => setDeleteItem(null) })} title={t('deleteTitle')} message={t('deleteMessage', { name: deleteItem?.productName ?? '' })} confirmLabel={tCommon('delete')} variant="danger" isLoading={isDeleting} />
        <PaywallModal isOpen={paywallOpen} onClose={() => setPaywallOpen(false)} feature="supplier_products" intent="create" />
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
