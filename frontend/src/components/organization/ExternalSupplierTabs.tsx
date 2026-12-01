// @ts-nocheck
'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { FileText, LayoutGrid, List, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/shared/DataTable';
import { SearchWithFilter } from '@/components/shared/SearchWithFilter';
import { EmptyState } from '@/components/shared/EmptyState';
import { CurrencyValue } from '@/components/shared/CurrencyValue';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Pagination } from '@/components/shared/Pagination';
import { FilterPopover, DateRangeField } from '@/components/shared/FilterPopover';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { SupplierProductCard } from '@/components/supplier-products/SupplierProductCard';
import { SupplierCatalogCard } from '@/components/supplier-products/SupplierCatalogCard';
import { useExternalSupplierProducts, useInfiniteExternalSupplierProducts, useCatalogImports, useInfiniteCatalogImports, useDeleteCatalogProduct, type CatalogProduct, type CatalogImport } from '@/hooks/useCatalogImports';
import { AddProductSheet } from '@/components/catalog-imports/AddProductSheet';
import { useListFilters } from '@/hooks/useListFilters';
import { useAuth } from '@/lib/auth';
import { ROUTES } from '@/constants/routes';
import { UrgentOrderSheet } from '@/components/procurement/UrgentOrderSheet';
import type { ColumnDef } from '@tanstack/react-table';
import type { SupplierProduct } from '@/hooks/useSupplierProducts';

export function ExternalSupplierTabs({ externalSupplierId }: { externalSupplierId: string }) {
  const t = useTranslations('supplierTabs');
  const tFilters = useTranslations('filters');
  const router = useRouter();
  const { can } = useAuth();
  const canCreateRfq = can('rfq.create');
  const [activeTab, setActiveTab] = useState<'products' | 'catalogs'>('products');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const [showUrgentSheet, setShowUrgentSheet] = useState(false);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CatalogProduct | null>(null);
  const [deleteProductItem, setDeleteProductItem] = useState<CatalogProduct | null>(null);
  const { mutate: deleteProduct, isPending: isDeletingProduct } = useDeleteCatalogProduct(
    deleteProductItem?.catalogId || editingProduct?.catalogId || 'placeholder',
  );

  const [productsSearch, setProductsSearch] = useState('');
  const [catalogsSearch, setCatalogsSearch] = useState('');
  const [debouncedProducts, setDebouncedProducts] = useState('');
  const [debouncedCatalogs, setDebouncedCatalogs] = useState('');

  useEffect(() => { const id = setTimeout(() => setDebouncedProducts(productsSearch), 300); return () => clearTimeout(id); }, [productsSearch]);
  useEffect(() => { const id = setTimeout(() => setDebouncedCatalogs(catalogsSearch), 300); return () => clearTimeout(id); }, [catalogsSearch]);

  const productFilters = useListFilters();
  const catalogFilters = useListFilters();

  const currentSearch = activeTab === 'products' ? productsSearch : catalogsSearch;
  const setCurrentSearch = activeTab === 'products' ? setProductsSearch : setCatalogsSearch;

  const [productsPage, setProductsPage] = useState(1);
  const [productsPageSize, setProductsPageSize] = useState(10);
  const [catalogsPage, setCatalogsPage] = useState(1);
  const [catalogsPageSize, setCatalogsPageSize] = useState(10);

  // Reset pagination when search/filters change — intentional cascading render to keep results in sync
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setProductsPage(1); }, [debouncedProducts, productFilters.filters]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setCatalogsPage(1); }, [debouncedCatalogs, catalogFilters.filters]);

  const activeFilters = activeTab === 'products' ? productFilters : catalogFilters;

  // Products: external supplier aggregated
  const publicProductsQuery = useExternalSupplierProducts(externalSupplierId, {
    limit: productsPageSize,
    page: productsPage,
    search: debouncedProducts || undefined,
  });

  const {
    data: productsInfinite,
    isLoading: productsInfiniteLoading,
    fetchNextPage: fetchNextProducts,
    hasNextPage: hasNextProducts,
    isFetchingNextPage: isFetchingNextProducts,
  } = useInfiniteExternalSupplierProducts(externalSupplierId, {
    limit: 12,
    search: debouncedProducts || undefined,
  });

  // Catalogs: list catalog imports for external supplier
  const publicCatalogsQuery = useCatalogImports({
    externalSupplierId,
    limit: catalogsPageSize,
    page: catalogsPage,
    search: debouncedCatalogs || undefined,
    status: 'COMPLETED',
  });

  const {
    data: catalogsInfinite,
    isLoading: catalogsInfiniteLoading,
    fetchNextPage: fetchNextCatalogs,
    hasNextPage: hasNextCatalogs,
    isFetchingNextPage: isFetchingNextCatalogs,
  } = useInfiniteCatalogImports({
    externalSupplierId,
    limit: 12,
    search: debouncedCatalogs || undefined,
    status: 'COMPLETED',
  });

  const isGrid = viewMode === 'grid';

  const listProducts = (publicProductsQuery.data?.data ?? []) as unknown as SupplierProduct[];
  const listProductsMeta = publicProductsQuery.data?.meta as { page?: number; totalPages?: number; total?: number; limit?: number } | undefined;
  const listProductsTotal = listProductsMeta?.total ?? listProducts.length;
  const listProductsTotalPages = listProductsMeta?.totalPages ?? (listProductsTotal > 0 ? Math.ceil(listProductsTotal / productsPageSize) : 1);

  const listCatalogsRaw = useMemo(() => (publicCatalogsQuery.data?.data ?? []) as CatalogImport[], [publicCatalogsQuery.data?.data]);
  const listCatalogsMeta = publicCatalogsQuery.data?.meta as { page?: number; totalPages?: number; total?: number; limit?: number } | undefined;
  const rawListCatalogsTotal = listCatalogsMeta?.total ?? listCatalogsRaw.length;
  const listCatalogs = useMemo(() => listCatalogsRaw.filter((c) => c.status === 'COMPLETED'), [listCatalogsRaw]);

  const infiniteProducts = (productsInfinite?.pages.flatMap((p) => p.data) ?? []) as unknown as SupplierProduct[];
  const infiniteCatalogs = useMemo(() => (catalogsInfinite?.pages.flatMap((p) => p.data) ?? []).filter((c) => (c as CatalogImport).status === 'COMPLETED'), [catalogsInfinite?.pages]);

  const productsBadgeCount = isGrid
    ? ((productsInfinite?.pages[0]?.meta as { total?: number } | undefined)?.total ?? infiniteProducts.length)
    : listProductsTotal;
  const catalogsBadgeCount = isGrid
    ? ((catalogsInfinite?.pages[0]?.meta as { total?: number } | undefined)?.total ?? infiniteCatalogs.length)
    : listCatalogs.length;

  const productsLoading = isGrid ? productsInfiniteLoading : publicProductsQuery.isLoading;
  const catalogsLoading = isGrid ? catalogsInfiniteLoading : publicCatalogsQuery.isLoading;

  const [selected, setSelected] = useState<Map<string, SupplierProduct>>(new Map());
  const selectedCount = selected.size;
  const selectedItems = useMemo(() => Array.from(selected.values()), [selected]);
  const isSelected = useCallback((id: string) => selected.has(id), [selected]);
  const toggleProduct = useCallback((p: SupplierProduct) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(p.id)) next.delete(p.id);
      else next.set(p.id, p);
      return next;
    });
  }, []);
  const clearSelection = useCallback(() => setSelected(new Map()), []);
  const visibleProducts = isGrid ? infiniteProducts : listProducts;
  const allVisibleSelected = visibleProducts.length > 0 && visibleProducts.every((p) => selected.has(p.id));
  const someVisibleSelected = visibleProducts.some((p) => selected.has(p.id));
  const toggleSelectAllVisible = useCallback(() => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allVisibleSelected) visibleProducts.forEach((p) => next.delete(p.id));
      else visibleProducts.forEach((p) => next.set(p.id, p));
      return next;
    });
  }, [allVisibleSelected, visibleProducts]);

  // Clear selection when switching supplier — intentional sync on external prop change
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { clearSelection(); }, [externalSupplierId, clearSelection]);

  const handleCreateRfq = useCallback(() => {
    if (selectedCount === 0) return;
    const items = selectedItems.map((p) => ({
      productName: p.productName,
      quantity: (p as unknown as { quantity?: number | null }).quantity ?? 1,
      specifications: (p as unknown as { description?: string | null }).description ?? '',
    }));
    try { sessionStorage.setItem('rfq_prefill', JSON.stringify({ supplierId: externalSupplierId, items })); } catch {}
    router.push(ROUTES.PROCUREMENT_NEW);
  }, [selectedItems, selectedCount, externalSupplierId, router]);

  const handleUrgentOrder = useCallback(() => {
    if (selectedCount === 0) return;
    setShowUrgentSheet(true);
  }, [selectedCount]);

  const productListColumns: ColumnDef<SupplierProduct>[] = useMemo(() => {
    const selectCol: ColumnDef<SupplierProduct> = {
      id: 'select',
      header: () => (
        <input type="checkbox" aria-label={t('selectAll')} checked={allVisibleSelected} ref={(el) => { if (el) el.indeterminate = !allVisibleSelected && someVisibleSelected; }} onChange={toggleSelectAllVisible} className="h-4 w-4 rounded border-border accent-primary cursor-pointer" />
      ),
      cell: ({ row }: { row: { original: SupplierProduct } }) => (
        <input type="checkbox" aria-label={t('selectProductAria', { name: row.original.productName })} checked={isSelected(row.original.id)} onChange={() => toggleProduct(row.original)} onClick={(e) => e.stopPropagation()} className="h-4 w-4 rounded border-border accent-primary cursor-pointer" />
      ),
      size: 32,
      enableSorting: false,
    };
    const base: ColumnDef<SupplierProduct>[] = [
      { accessorKey: 'productName', header: t('productColumn'), cell: ({ row }: { row: { original: SupplierProduct } }) => <span className="font-medium">{row.original.productName}</span> },
      { accessorKey: 'manufacturer', header: t('manufacturerColumn'), cell: ({ row }: { row: { original: SupplierProduct } }) => (row.original as unknown as { manufacturer?: string | null }).manufacturer || '—' },
      { accessorKey: 'unitPrice', header: t('priceColumn'), cell: ({ row }: { row: { original: SupplierProduct } }) => (row.original as unknown as { unitPrice?: number | null }).unitPrice==null ? '—' : <CurrencyValue value={(row.original as unknown as { unitPrice: number }).unitPrice} originalCurrency={(row.original as unknown as { currency?: string | null }).currency ?? 'USD'} /> },
      { accessorKey: 'quantity', header: t('qtyColumn'), cell: ({ row }: { row: { original: SupplierProduct } }) => (row.original as unknown as { quantity?: number | null }).quantity ?? '—' },
    ];
    if (activeTab === 'products' && canCreateRfq) return [selectCol, ...base] as ColumnDef<SupplierProduct>[];
    return base as ColumnDef<SupplierProduct>[];
  }, [allVisibleSelected, someVisibleSelected, toggleSelectAllVisible, isSelected, toggleProduct, activeTab, canCreateRfq, t]);

  const showSelectionBar = activeTab === 'products' && canCreateRfq && selectedCount > 0;

  // Edit/delete for external products (via catalog product endpoints)
  const canUpdateCatalog = can('catalog.update');
  const defaultCatalogIdForAdd = listCatalogs[0]?.id || '';

  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader
          title={t('title')}
          action={
            activeTab === 'products' && canUpdateCatalog ? (
              <Button variant="primary" size="sm" leftIcon={<Plus size={15} />} onClick={() => setAddProductOpen(true)}>
                {t('addProduct')}
              </Button>
            ) : undefined
          }
        />
        <div className="flex flex-col gap-2 px-4 sm:px-6 pt-2 pb-0 sm:flex-row sm:items-center sm:justify-between sm:pb-0">
          <div className="flex items-center gap-6 shrink-0">
            <button type="button" onClick={() => setActiveTab('products')} className={`relative pb-2 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${activeTab === 'products' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              {t('productsTab')} <span className="ml-1.5 text-xs font-normal text-muted-foreground">({productsBadgeCount})</span>
            </button>
            <button type="button" onClick={() => setActiveTab('catalogs')} className={`relative pb-2 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${activeTab === 'catalogs' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              {t('catalogsTab')} <span className="ml-1.5 text-xs font-normal text-muted-foreground">({catalogsBadgeCount})</span>
            </button>
          </div>
          <div className="w-full sm:w-auto pb-2 flex items-center gap-2">
            <SearchWithFilter
              value={currentSearch}
              onChange={setCurrentSearch}
              placeholder={activeTab === 'products' ? t('searchProductsPlaceholder') : t('searchCatalogsPlaceholder')}
              className="w-full sm:w-72"
              filterOpen={activeFilters.open}
              onFilterOpenChange={(open) => (open ? activeFilters.openPopover() : activeFilters.closePopover())}
              activeCount={activeFilters.activeCount}
              filterContent={
                <FilterPopover onApply={() => activeFilters.apply()} onReset={() => activeFilters.reset()}>
                  <DateRangeField
                    dateFieldValue={activeFilters.draft.dateField ?? 'createdAt'}
                    onDateFieldChange={(v) => activeFilters.setDraftField('dateField', v || undefined)}
                    dateFieldOptions={[
                      { value: 'createdAt', label: tFilters('dateFieldCreatedAt') },
                      { value: 'updatedAt', label: tFilters('dateFieldUpdatedAt') },
                    ]}
                    dateFieldLabel={tFilters('dateField')}
                    range={{ from: activeFilters.draft.dateFrom, to: activeFilters.draft.dateTo }}
                    onRangeChange={(r) => { activeFilters.setDraftField('dateFrom', r.from); activeFilters.setDraftField('dateTo', r.to); }}
                  />
                </FilterPopover>
              }
            />
            <div className="flex items-center rounded-md border border-border overflow-hidden shrink-0">
              <button type="button" aria-label={t('listView')} onClick={() => setViewMode('list')} className={`p-2 transition-colors ${viewMode === 'list' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                <List size={16} />
              </button>
              <button type="button" aria-label={t('gridView')} onClick={() => setViewMode('grid')} className={`p-2 transition-colors ${viewMode === 'grid' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                <LayoutGrid size={16} />
              </button>
            </div>
          </div>
        </div>
        <CardContent className="p-0">
          {activeTab === 'products' ? (
            viewMode === 'list' ? (
              <>
                <DataTable
                  columns={productListColumns}
                  data={listProducts}
                  isLoading={productsLoading}
                  mobileView="cards"
                  mobileColumns={canCreateRfq ? ['productName','manufacturer','unitPrice','quantity'] : ['productName','manufacturer','unitPrice','quantity']}
                  getRowActions={
                    canUpdateCatalog
                      ? (row: SupplierProduct) => [
                          { label: t('edit'), onClick: () => setEditingProduct(row as unknown as CatalogProduct) },
                          { label: t('delete'), onClick: () => setDeleteProductItem(row as unknown as CatalogProduct), destructive: true },
                        ]
                      : undefined
                  }
                  emptyState={<EmptyState icon={FileText} title={debouncedProducts ? t('noMatchingProductsTitle') : t('noProductsTitle')} description={debouncedProducts ? t('noMatchingProductsDesc') : t('noProductsExternalDesc')} />}
                  hasActiveFilters={Boolean(debouncedProducts || productFilters.hasActiveFilters)}
                  onClearFilters={() => { setProductsSearch(''); productFilters.clearFilters(); }}
                />
                {!productsLoading && listProductsTotal > 0 && (
                  <div className="px-4 py-3 border-t border-border">
                    <Pagination currentPage={productsPage} totalPages={listProductsTotalPages} pageSize={productsPageSize} totalItems={listProductsTotal} onPageChange={setProductsPage} onPageSizeChange={(size) => { setProductsPageSize(size); setProductsPage(1); }} disabled={productsLoading} />
                  </div>
                )}
              </>
            ) : (
              <div className="p-3">
                {productsLoading ? (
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
                  <EmptyState icon={FileText} title={debouncedProducts ? t('noMatchingProductsTitle') : t('noProductsTitle')} description={debouncedProducts ? t('noMatchingProductsDesc') : t('noProductsExternalDesc')} />
                ) : (
                  <>
                    {canCreateRfq && infiniteProducts.length > 0 && (
                      <div className="flex items-center justify-between mb-3 px-1">
                        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                          <input type="checkbox" checked={allVisibleSelected} ref={(el)=>{ if(el) el.indeterminate = !allVisibleSelected && someVisibleSelected; }} onChange={toggleSelectAllVisible} className="h-4 w-4 rounded border-border accent-primary cursor-pointer" />
                          <span className="text-sm text-muted-foreground">{allVisibleSelected ? t('deselectAll') : t('selectAll')}</span>
                        </label>
                        {selectedCount > 0 && <span className="text-xs text-muted-foreground">{t('selectedCount', { count: selectedCount })}</span>}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {infiniteProducts.map((p) => (
                        <SupplierProductCard
                          key={p.id}
                          product={p as unknown as SupplierProduct}
                          selected={isSelected(p.id)}
                          selectable={canCreateRfq}
                          onToggle={toggleProduct}
                          onEdit={canUpdateCatalog ? (prod) => setEditingProduct(prod as unknown as CatalogProduct) : undefined}
                          onDelete={canUpdateCatalog ? (prod) => setDeleteProductItem(prod as unknown as CatalogProduct) : undefined}
                        />
                      ))}
                    </div>
                    <div className="flex flex-col items-center mt-6 gap-2">
                      {hasNextProducts ? (
                        <Button variant="outline" size="sm" onClick={() => fetchNextProducts()} isLoading={isFetchingNextProducts}>{t('loadMore')}</Button>
                      ) : (
                        <p className="text-xs text-muted-foreground py-2">{t('reachedEnd')}</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )
          ) : viewMode === 'list' ? (
            <>
              <DataTable
                columns={[
                  { accessorKey: 'name', header: t('catalogColumn'), cell: ({ row }: { row: { original: CatalogImport } }) => <span className="font-medium">{row.original.name}</span> },
                  { id: 'products', header: t('productsCountColumn'), cell: ({ row }: { row: { original: CatalogImport } }) => row.original._count?.products ?? 0 },
                  { accessorKey: 'createdAt', header: t('createdColumn'), cell: ({ row }: { row: { original: CatalogImport } }) => new Date(row.original.createdAt).toLocaleDateString() },
                ] as ColumnDef<CatalogImport>[]}
                data={listCatalogs}
                isLoading={catalogsLoading}
                onRowClick={(row) => router.push(`/app/catalog-imports/${row.id}`)}
                getRowActions={(row) => [{ label: t('view'), onClick: () => router.push(`/app/catalog-imports/${row.id}`) }]}
                mobileView="cards"
                mobileColumns={['name','products','createdAt']}
                emptyState={<EmptyState icon={FileText} title={debouncedCatalogs ? t('noMatchingCatalogsTitle') : t('noCatalogsTitle')} description={debouncedCatalogs ? t('noMatchingCatalogsDesc') : t('noCatalogsDesc')} />}
                hasActiveFilters={Boolean(debouncedCatalogs || catalogFilters.hasActiveFilters)}
                onClearFilters={() => { setCatalogsSearch(''); catalogFilters.clearFilters(); }}
              />
              {!catalogsLoading && listCatalogs.length > 0 && (
                <div className="px-4 py-3 border-t border-border">
                  <Pagination currentPage={catalogsPage} totalPages={listCatalogsMeta?.totalPages ?? 1} pageSize={catalogsPageSize} totalItems={rawListCatalogsTotal} onPageChange={setCatalogsPage} onPageSizeChange={(size) => { setCatalogsPageSize(size); setCatalogsPage(1); }} disabled={catalogsLoading} />
                </div>
              )}
            </>
          ) : (
            <div className="p-3">
              {catalogsLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="rounded-lg border border-border p-4 animate-pulse">
                      <div className="h-4 w-2/3 bg-muted rounded mb-2" />
                      <div className="h-3 w-1/2 bg-muted rounded" />
                    </div>
                  ))}
                </div>
              ) : infiniteCatalogs.length === 0 ? (
                <EmptyState icon={FileText} title={debouncedCatalogs ? t('noMatchingCatalogsTitle') : t('noCatalogsTitle')} description={debouncedCatalogs ? t('noMatchingCatalogsDesc') : t('noCatalogsDesc')} />
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {infiniteCatalogs.map((c) => (
                      <SupplierCatalogCard
                        key={c.id}
                        catalog={c as unknown as { id: string; name: string; fileName: string | null; fileUrl: string | null; mimeType: string | null; createdAt: string; _count?: { products: number } }}
                        onView={(cat) => router.push(`/app/catalog-imports/${cat.id}`)}
                      />
                    ))}
                  </div>
                  <div className="flex flex-col items-center mt-6 gap-2">
                    {hasNextCatalogs ? (
                      <Button variant="outline" size="sm" onClick={() => fetchNextCatalogs()} isLoading={isFetchingNextCatalogs}>{t('loadMore')}</Button>
                    ) : (
                      <p className="text-xs text-muted-foreground py-2">{t('reachedEnd')}</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </CardContent>
        {showSelectionBar && (
          <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2 px-4 py-3 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
            <Button variant="outline" size="sm" onClick={handleUrgentOrder} className="flex-1 sm:flex-none">{t('urgentOrder')}</Button>
            <Button size="sm" onClick={handleCreateRfq} className="flex-1 sm:flex-none">{t('createRfq')}</Button>
          </div>
        )}
      </Card>
      {addProductOpen && defaultCatalogIdForAdd && (
        <AddProductSheet catalogId={defaultCatalogIdForAdd} isOpen={addProductOpen} onClose={() => setAddProductOpen(false)} />
      )}
      {editingProduct && (
        <AddProductSheet catalogId={editingProduct.catalogId} product={editingProduct} isOpen={!!editingProduct} onClose={() => setEditingProduct(null)} />
      )}
      {deleteProductItem && (
        <ConfirmDialog
          isOpen={!!deleteProductItem}
          onClose={() => setDeleteProductItem(null)}
          onConfirm={() => deleteProduct(deleteProductItem.id, { onSuccess: () => setDeleteProductItem(null) })}
          title={t('deleteProductTitle')}
          message={t('deleteProductMessage', { name: deleteProductItem.productName })}
          confirmLabel={t('delete')}
          variant="danger"
          isLoading={isDeletingProduct}
        />
      )}
      {showUrgentSheet && (
        <UrgentOrderSheet onClose={() => setShowUrgentSheet(false)} initialSupplierIds={[externalSupplierId]} initialItems={selectedItems.map((p) => ({ productName: p.productName, quantity: (p as unknown as { quantity?: number | null }).quantity ?? 1 }))} />
      )}
    </>
  );
}
