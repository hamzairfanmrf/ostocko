// @ts-nocheck
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState, useMemo, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Upload, Plus, Package, RotateCcw, LayoutGrid, List, FileText, Eye, Download } from 'lucide-react';
import { SupplierProductCard } from '@/components/supplier-products/SupplierProductCard';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ActionMenuCell } from '@/components/shared/DataTable';
import { DataTable } from '@/components/shared/DataTable';
import { Pagination } from '@/components/shared/Pagination';
import { SearchWithFilter } from '@/components/shared/SearchWithFilter';
import { FilterPopover, DateRangeField } from '@/components/shared/FilterPopover';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/shared/Button';
import { RfqDetailSkeleton } from '@/components/shared/skeletons';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth';
import { UrgentOrderSheet } from '@/components/procurement/UrgentOrderSheet';
import { useCatalogImport, useDeleteCatalogImport, useConfirmCatalogImport, useRetryCatalogImport, useCatalogProducts, useInfiniteCatalogProducts, useDeleteCatalogProduct, type CatalogProduct } from '@/hooks/useCatalogImports';
import { useListState } from '@/hooks/useListState';
import { useListFilters } from '@/hooks/useListFilters';
import { AppImage } from '@/components/shared/AppImage';
import { DEFAULT_IMAGE } from '@/constants/assets';
import { FilePreviewModal } from '@/components/shared/FilePreviewModal';
import { AddProductSheet } from '@/components/catalog-imports/AddProductSheet';
import { productColumns } from '@/app/[locale]/(dashboard)/app/catalog-imports/[id]/product-columns';
import type { ColumnDef } from '@tanstack/react-table';

const STATUS_VARIANTS: Record<string, 'info' | 'warning' | 'success' | 'destructive'> = {
  PENDING: 'info',
  PROCESSING: 'warning',
  OCR_PROCESSING: 'info',
  CLASSIFYING: 'warning',
  REVIEW_REQUIRED: 'warning',
  COMPLETED: 'success',
  FAILED: 'destructive',
};

export default function CatalogImportDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string | undefined;
  const t = useTranslations('catalogImports');
  const { can } = useAuth();
  const [showDelete, setShowDelete] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showRetry, setShowRetry] = useState(false);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CatalogProduct | null>(null);
  const [deleteProductItem, setDeleteProductItem] = useState<CatalogProduct | null>(null);

  const { data: item, isLoading, isError, refetch } = useCatalogImport(id);

  const {
    page, pageSize, search, debouncedSearch,
    setPage, setPageSize, setSearch,
  } = useListState(20, 'createdAt', 'desc');
  const productListFilters = useListFilters();

  const productFilters = useMemo(() => ({
    page, limit: pageSize,
    search: debouncedSearch || undefined,
    dateField: productListFilters.filters.dateField || undefined,
    dateFrom: productListFilters.filters.dateFrom || undefined,
    dateTo: productListFilters.filters.dateTo || undefined,
  }), [page, pageSize, debouncedSearch, productListFilters.filters]);

  const {
    data: productsData,
    isLoading: productsLoading,
  } = useCatalogProducts(id, productFilters);

  const infiniteProductFilters = useMemo(() => ({
    search: debouncedSearch || undefined,
    dateField: productListFilters.filters.dateField || undefined,
    dateFrom: productListFilters.filters.dateFrom || undefined,
    dateTo: productListFilters.filters.dateTo || undefined,
  }), [debouncedSearch, productListFilters.filters]);

  const {
    data: infiniteData,
    isLoading: infiniteLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteCatalogProducts(id, { limit: 12, ...infiniteProductFilters });

  const { mutate: deleteImport, isPending: isDeleting } = useDeleteCatalogImport();
  const { mutate: confirmImport, isPending: isConfirming } = useConfirmCatalogImport();
  const { mutate: retryImport, isPending: isRetrying } = useRetryCatalogImport();
  const { mutate: deleteProduct, isPending: isDeletingProduct } = useDeleteCatalogProduct(id);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const [filePreviewOpen, setFilePreviewOpen] = useState(false);
  const canCreateRfq = can('rfq.create');
  const [selected, setSelected] = useState<Map<string, CatalogProduct>>(new Map());
  const [showUrgentSheet, setShowUrgentSheet] = useState(false);
  const selectedCount = selected.size;
  const selectedItems = useMemo(() => Array.from(selected.values()), [selected]);
  const isSelected = useCallback((id: string) => selected.has(id), [selected]);
  const toggleProduct = useCallback((p: CatalogProduct) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(p.id)) next.delete(p.id);
      else next.set(p.id, p);
      return next;
    });
  }, []);
  const handleCreateRfq = useCallback(() => {
    if (selectedCount === 0) return;
    const items = selectedItems.map((p) => ({
      productName: p.productName,
      quantity: p.quantity ?? 1,
      specifications: '',
    }));
    try {
      sessionStorage.setItem('rfq_prefill', JSON.stringify({ catalogImportId: id, items }));
    } catch { }
    router.push(ROUTES.PROCUREMENT_NEW);
  }, [selectedItems, selectedCount, id, router]);
  const handleUrgentOrder = useCallback(() => {
    if (selectedCount === 0) return;
    setShowUrgentSheet(true);
  }, [selectedCount]);

  const productListColumnsWithSelect = useMemo(() => {
    if (!canCreateRfq) return productColumns as unknown as ColumnDef<CatalogProduct>[];
    const visible = (productsData?.data ?? []) as CatalogProduct[];
    const all = visible.length > 0 && visible.every((p) => selected.has(p.id));
    const some = visible.some((p) => selected.has(p.id));
    const selectCol: ColumnDef<CatalogProduct> = {
      id: 'select',
      header: () => (
        <input
          type="checkbox"
          aria-label={t('selectAllAria')}
          checked={all}
          ref={(el) => { if (el) el.indeterminate = !all && some; }}
          onChange={() => {
            setSelected((prev) => {
              const next = new Map(prev);
              if (all) visible.forEach((p) => next.delete(p.id));
              else visible.forEach((p) => next.set(p.id, p));
              return next;
            });
          }}
          className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
        />
      ),
      cell: ({ row }: { row: { original: CatalogProduct } }) => (
        <input
          type="checkbox"
          aria-label={t('selectProductAria', { name: row.original.productName })}
          checked={isSelected(row.original.id)}
          onChange={() => toggleProduct(row.original)}
          onClick={(e) => e.stopPropagation()}
          className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
        />
      ),
      size: 32,
      enableSorting: false,
    } as ColumnDef<CatalogProduct>;
    return [selectCol, ...(productColumns as unknown as ColumnDef<CatalogProduct>[])];
  }, [canCreateRfq, productsData?.data, isSelected, toggleProduct, selected, t]);

  if (isLoading) return <RfqDetailSkeleton />;

  if (isError || !item) {
    return (
      <PageContainer>
        <PageHeader
          title={t('detailTitle')}
          backHref={ROUTES.CATALOG_IMPORTS}
          breadcrumb={[
            { label: t('title'), href: ROUTES.CATALOG_IMPORTS },
            { label: t('detailBreadcrumb') },
          ]}
        />
        <div className="py-5">
          <div className="rounded-lg bg-card p-4 flex items-start gap-3 ">
            <Upload className="mt-0.5 text-destructive shrink-0" size={18} />
            <div className="flex flex-col sm:flex-row gap-5 items-center flex-1 min-w-0">
              <div className='flex-1'>
                <h4 className="text-sm font-semibold text-destructive">{t('importFailed')}</h4>
                <p className="text-sm text-muted-foreground mb-3">{item.errorMessage || 'AI extraction failed.'}</p>
              </div>
              <Button variant="outline" size="sm" leftIcon={<RotateCcw size={14} />} className='ms-auto' onClick={() => setShowRetry(true)} isLoading={isRetrying}>{t('retryExtraction')}</Button>
            </div>
          </div>
        </div>
      </PageContainer>
    );
  }

  const totalPages = productsData?.meta?.totalPages ?? 1;
  const totalItems = productsData?.meta?.total;
  const productCount = totalItems ?? item._count?.products ?? 0;
  const infiniteProducts = (infiniteData?.pages.flatMap((p) => p.data) ?? []) as CatalogProduct[];

  return (
    <PageContainer>
      <PageHeader
        title={item.fileName || item.name}
        backHref={ROUTES.CATALOG_IMPORTS}
        breadcrumb={[
          { label: t('title'), href: ROUTES.CATALOG_IMPORTS },
          { label: item.fileName || item.name },
        ]}
        actions={
          can('catalog.update') ? (
            <ActionMenuCell
              actions={[
                ...(item.status === 'REVIEW_REQUIRED'
                  ? [{ label: t('confirm'), onClick: () => setShowConfirm(true) } as const]
                  : []),
                ...(item.status === 'FAILED'
                  ? [{ label: t('retryLabel'), onClick: () => setShowRetry(true) } as const]
                  : []),
                { label: t('delete'), onClick: () => setShowDelete(true), destructive: true as const },
              ]}
            />
          ) : undefined
        }
      />

      {showConfirm && (
        <ConfirmDialog
          isOpen={showConfirm}
          onClose={() => setShowConfirm(false)}
          onConfirm={() =>
            confirmImport(item.id, {
              onSuccess: () => setShowConfirm(false),
            })
          }
          title={t('confirmTitle')}
          message={t('confirmMessage', { name: item.fileName || item.name })}
          confirmLabel={t('confirm')}
          variant="info"
          isLoading={isConfirming}
        />
      )}

      {showDelete && (
        <ConfirmDialog
          isOpen={showDelete}
          onClose={() => setShowDelete(false)}
          onConfirm={() =>
            deleteImport(item.id, {
              onSuccess: () => router.push(ROUTES.CATALOG_IMPORTS),
            })
          }
          title={t('deleteTitle')}
          message={t('deleteMessage', { name: item.fileName || item.name })}
          confirmLabel={t('delete')}
          variant="danger"
          isLoading={isDeleting}
        />
      )}

      {showRetry && (
        <ConfirmDialog
          isOpen={showRetry}
          onClose={() => setShowRetry(false)}
          onConfirm={() =>
            retryImport(item.id, {
              onSuccess: () => setShowRetry(false),
            })
          }
          title={t('retryTitle')}
          message={t('retryMessage', { name: item.fileName || item.name })}
          confirmLabel={t('retryLabel')}
          variant="info"
          isLoading={isRetrying}
        />
      )}

      {item.status === 'FAILED' && can('catalog.update') && (
        <div className="py-5">
          <div className="rounded-lg bg-card p-4 flex items-start gap-3 ">
            <Upload className="mt-0.5 text-destructive shrink-0" size={18} />
            <div className="flex flex-col sm:flex-row gap-5 items-center flex-1 min-w-0">
              <div className='flex-1'>
                <h4 className="text-sm font-semibold text-destructive">{t('importFailedDe')}</h4>
                <p className="text-sm text-muted-foreground mb-3">{item.errorMessage || 'AI extraction failed.'}</p>
              </div>
              <Button variant="outline" size="sm" leftIcon={<RotateCcw size={14} />} className='ms-auto' onClick={() => setShowRetry(true)} isLoading={isRetrying}>{t('retryExtraction')}</Button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-6">
        <Card>
          <CardHeader
            title={t('generalInfo')}
            action={
              <StatusBadge variant={STATUS_VARIANTS[item.status] ?? 'info'} label={item.status} loading={item.status === 'OCR_PROCESSING' || item.status === 'CLASSIFYING'} />
            }
          />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('fileName')}</span>
                <p className="text-sm text-foreground mt-0.5">{item.fileName || '\u2014'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('sourceType')}</span>
                <p className="text-sm text-foreground mt-0.5">{item.sourceType || '\u2014'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('supplierName')}</span>
                <p className="text-sm text-foreground mt-0.5">{item.externalSupplierName || '\u2014'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('supplierEmail')}</span>
                <p className="text-sm text-foreground mt-0.5">{item.externalSupplierEmail || '\u2014'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('supplierPhone')}</span>
                <p className="text-sm text-foreground mt-0.5">{item.externalSupplierPhone || '\u2014'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('supplierCity')}</span>
                <p className="text-sm text-foreground mt-0.5">{item.externalSupplierCity || '\u2014'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('supplierCountry')}</span>
                <p className="text-sm text-foreground mt-0.5">{item.externalSupplierCountry || '\u2014'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('confirmation')}</span>
                <p className="text-sm text-foreground mt-0.5">
                  {item.confirmedAt ? new Date(item.confirmedAt).toLocaleDateString() : '\u2014'}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('createdAt')}</span>
                <p className="text-sm text-foreground mt-0.5">
                  {new Date(item.createdAt).toLocaleDateString()}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('updatedAt')}</span>
                <p className="text-sm text-foreground mt-0.5">
                  {new Date(item.updatedAt).toLocaleDateString()}
                </p>
              </div>
              {item.errorMessage && (
                <div className="sm:col-span-2">
                  <span className="text-xs font-medium text-destructive uppercase tracking-wide">{t('errorMessage')}</span>
                  <p className="text-sm text-destructive mt-0.5">{item.errorMessage}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {item.fileUrl && (
          <Card className="overflow-hidden">
            <CardHeader title={t('catalogFile')} />
            <CardContent className="p-0">
              <div className="flex flex-row gap-0">
                <div className="w-32 h-32 shrink-0 border-r border-border bg-muted/20 flex items-center justify-center overflow-hidden">
                  {item.mimeType?.startsWith('image/') ? (
                    <AppImage src={item.fileUrl} alt={item.fileName || item.name} fallback={DEFAULT_IMAGE} preview={false} className="h-full w-full rounded-none border-0" imageClassName="object-cover" />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-muted-foreground">
                      <FileText size={28} />
                      <span className="text-[10px] uppercase">{item.mimeType?.includes('pdf') ? t('pdfType') : t('catalogFileType')}</span>
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 min-w-0 flex flex-col gap-2">
                  <h4 className="font-medium text-sm truncate">{item.fileName || t('catalogFileFallback')}</h4>
                  <p className="text-xs text-muted-foreground">{item.mimeType || t('catalogFileType')} • {new Date(item.createdAt).toLocaleDateString()}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <Button variant="outline" size="sm" leftIcon={<Eye size={14} />} onClick={() => setFilePreviewOpen(true)}>{t('view')}</Button>
                    <a href={item.fileUrl!} download={item.fileName || undefined}>
                      <Button variant="outline" size="sm" leftIcon={<Download size={14} />}>{t('download')}</Button>
                    </a>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
        {item.fileUrl && (
          <FilePreviewModal isOpen={filePreviewOpen} onClose={() => setFilePreviewOpen(false)} title={item.name} fileName={item.fileName || item.name} mimeType={item.mimeType || null} fetchUrl={item.fileUrl!} />
        )}

        <Card className="overflow-hidden">
          <CardHeader
            title={t('productsWithCount', { count: productCount })}
            action={
              can('catalog.update') ? (
                <Button variant="primary" size="sm" leftIcon={<Plus size={15} />} onClick={() => setAddProductOpen(true)} className="shrink-0">
                  {t('addProduct')}
                </Button>
              ) : undefined
            }
          />
          <div className="flex flex-row items-center justify-end gap-2 px-4 sm:px-6 pt-2 pb-0">
            <div className="w-full sm:w-auto pb-2 flex items-center gap-2 flex-1 justify-end sm:flex-none sm:justify-end">
              <SearchWithFilter
                value={search}
                onChange={setSearch}
                placeholder={t('searchProductsPlaceholder')}
                className="w-full sm:w-72"
                filterOpen={productListFilters.open}
                onFilterOpenChange={(open) => (open ? productListFilters.openPopover() : productListFilters.closePopover())}
                activeCount={productListFilters.activeCount}
                filterContent={
                  <FilterPopover onApply={() => productListFilters.apply()} onReset={() => productListFilters.reset()}>
                    <DateRangeField
                      dateFieldValue={productListFilters.draft.dateField ?? 'createdAt'}
                      onDateFieldChange={(v) => productListFilters.setDraftField('dateField', v || undefined)}
                      dateFieldOptions={[
                        { value: 'createdAt', label: t('dateFieldCreated') },
                        { value: 'updatedAt', label: t('dateFieldUpdated') },
                      ]}
                      dateFieldLabel={t('dateFieldLabel')}
                      range={{ from: productListFilters.draft.dateFrom, to: productListFilters.draft.dateTo }}
                      onRangeChange={(r) => {
                        productListFilters.setDraftField('dateFrom', r.from);
                        productListFilters.setDraftField('dateTo', r.to);
                      }}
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
            {viewMode === 'list' ? (
              <>
                <DataTable
                  columns={productListColumnsWithSelect as never}
                  data={productsData?.data ?? []}
                  isLoading={productsLoading}
                  getRowActions={
                    can('catalog.update')
                      ? (product) => [
                        { label: t('edit'), onClick: () => setEditingProduct(product) },
                        { label: t('delete'), onClick: () => setDeleteProductItem(product), destructive: true },
                      ]
                      : undefined
                  }
                  meta={{ onEdit: setEditingProduct, t }}
                  emptyState={
                    <EmptyState
                      icon={Package}
                      title={search ? t('noMatchingProducts') : t('noProductsYet')}
                      description={
                        search
                          ? t('noProductsSearchDesc')
                          : t('noProductsDesc')
                      }
                    />
                  }
                />
                {totalPages > 1 && (
                  <div className="p-4 border-t border-border">
                    <Pagination
                      currentPage={page}
                      totalPages={totalPages}
                      pageSize={pageSize}
                      totalItems={totalItems}
                      onPageChange={setPage}
                      onPageSizeChange={setPageSize}
                      disabled={productsLoading}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="p-3">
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
                  <EmptyState
                    icon={Package}
                    title={search ? t('noMatchingProducts') : t('noProductsYet')}
                    description={
                      search
                        ? t('noProductsSearchDesc')
                        : t('noProductsDesc')
                    }
                  />
                ) : (
                  <>
                    {canCreateRfq && infiniteProducts.length > 0 && (
                      <div className="flex items-center justify-between mb-3 px-1">
                        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={infiniteProducts.length > 0 && infiniteProducts.every((p) => selected.has(p.id))}
                            ref={(el) => { if (el) el.indeterminate = !infiniteProducts.every((p) => selected.has(p.id)) && infiniteProducts.some((p) => selected.has(p.id)); }}
                            onChange={() => {
                              const visible = infiniteProducts;
                              const all = visible.every((p) => selected.has(p.id));
                              setSelected((prev) => {
                                const next = new Map(prev);
                                if (all) visible.forEach((p) => next.delete(p.id));
                                else visible.forEach((p) => next.set(p.id, p));
                                return next;
                              });
                            }}
                            className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                          />
                          <span className="text-sm text-muted-foreground">{infiniteProducts.every((p) => selected.has(p.id)) ? t('deselectAll') : t('selectAll')}</span>
                        </label>
                        {selectedCount > 0 && <span className="text-xs text-muted-foreground">{t('selectedCount', { count: selectedCount })}</span>}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {infiniteProducts.map((p) => (
                        <SupplierProductCard
                          key={p.id}
                          product={p as unknown as import('@/hooks/useSupplierProducts').SupplierProduct}
                          selected={isSelected(p.id)}
                          selectable={canCreateRfq}
                          onToggle={(prod) => toggleProduct(prod as unknown as CatalogProduct)}
                          onEdit={can('catalog.update') ? () => setEditingProduct(p) : undefined}
                          onDelete={can('catalog.update') ? () => setDeleteProductItem(p) : undefined}
                        />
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
          </CardContent>
          {selectedCount > 0 && canCreateRfq && (
            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2 px-4 py-3 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
              <Button variant="outline" size="sm" onClick={handleUrgentOrder} className="flex-1 sm:flex-none">{t('urgentOrder')}</Button>
              <Button size="sm" onClick={handleCreateRfq} className="flex-1 sm:flex-none">{t('createRfq')}</Button>
            </div>
          )}
        </Card>
      </div>

      {showUrgentSheet && (
        <UrgentOrderSheet
          onClose={() => setShowUrgentSheet(false)}
          initialItems={selectedItems.map((p) => ({ productName: p.productName, quantity: p.quantity ?? 1 }))}
        />
      )}

      {addProductOpen && (
        <AddProductSheet
          catalogId={item.id}
          isOpen={addProductOpen}
          onClose={() => setAddProductOpen(false)}
        />
      )}
      {editingProduct && (
        <AddProductSheet
          catalogId={item.id}
          product={editingProduct}
          isOpen={!!editingProduct}
          onClose={() => setEditingProduct(null)}
        />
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
    </PageContainer>
  );
}
