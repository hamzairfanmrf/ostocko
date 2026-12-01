'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState, useMemo, useEffect } from 'react';
import { Upload, Plus, Package, RotateCcw, X, LayoutGrid, List, FileText, Eye, Download } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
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
import { SimplePageSkeleton } from '@/components/shared/skeletons';
import { FormInput } from '@/components/shared/FormInput';
import { SearchableSelect } from '@/components/shared/SearchableSelect';
import { CURRENCY_OPTIONS } from '@/constants/currencies';
import { DatePicker } from '@/components/ui/date-picker';
import { todayDateString } from '@/lib/expiry';
import { AppImage } from '@/components/shared/AppImage';
import { DEFAULT_IMAGE } from '@/constants/assets';
import { FilePreviewModal } from '@/components/shared/FilePreviewModal';
import { SupplierProductCard } from '@/components/supplier-products/SupplierProductCard';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth';
import { useSupplierCatalog, useDeleteSupplierCatalog, useConfirmSupplierCatalog, useRetrySupplierCatalog, useSupplierCatalogProducts, useInfiniteSupplierCatalogProducts, useDeleteSupplierCatalogProduct, useAddSupplierCatalogProduct, useUpdateSupplierCatalogProduct } from '@/hooks/useSupplierCatalogs';
import { useListState } from '@/hooks/useListState';
import { useListFilters } from '@/hooks/useListFilters';
import { createColumnHelper } from '@tanstack/react-table';
import { CurrencyValue } from '@/components/shared/CurrencyValue';
import { addCatalogProductSchema, type AddCatalogProductInput } from '@/schemas/catalog';

const STATUS_VARIANTS: Record<string, 'info' | 'warning' | 'success' | 'destructive'> = {
  PENDING: 'info', PROCESSING: 'warning', OCR_PROCESSING: 'info', CLASSIFYING: 'warning', REVIEW_REQUIRED: 'warning', COMPLETED: 'success', FAILED: 'destructive',
};

type CatalogProduct = import('@/hooks/useSupplierProducts').SupplierProduct;

function CatalogProductSheet({ catalogId, product, isOpen, onClose }: { catalogId: string; product?: CatalogProduct | null; isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('supplierCatalogs');
  const tCommon = useTranslations('common');
  const isEdit = !!product;
  const { mutate: addProduct, isPending: isAdd } = useAddSupplierCatalogProduct(catalogId);
  const { mutate: updateProduct, isPending: isUpdate } = useUpdateSupplierCatalogProduct(catalogId);
  const isPending = isAdd || isUpdate;
  const { register, handleSubmit, formState: { errors }, reset, setValue, control } = useForm<AddCatalogProductInput>({ resolver: zodResolver(addCatalogProductSchema) as never });
  const currencyValue = useWatch({ control, name: 'currency' }) as string | undefined;
  const expiryDate = useWatch({ control, name: 'expiryDate' }) as string | undefined;
  useEffect(() => {
    if (product) {
      setValue('productName', product.productName);
      setValue('unitPrice', product.unitPrice ?? 0);
      setValue('discountPercent', product.discountPercent ?? undefined);
      setValue('quantity', product.quantity ?? undefined);
      setValue('promoQuantity', product.promoQuantity ?? undefined);
      setValue('freeQuantity', product.freeQuantity ?? undefined);
      setValue('manufacturer', product.manufacturer ?? undefined);
      setValue('expiryDate', product.expiryDate ?? undefined);
      setValue('currency', product.currency ?? undefined);
    } else {
      reset();
    }
  }, [product, setValue, reset, isOpen]);
  const onSubmit = (data: AddCatalogProductInput) => {
    const cleaned = { ...data, expiryDate: data.expiryDate || undefined, currency: data.currency || undefined };
    if (isEdit && product) updateProduct({ productId: product.id, data: cleaned }, { onSuccess: onClose });
    else addProduct(cleaned as Record<string, unknown>, { onSuccess: () => { reset(); onClose(); } });
  };
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">{isEdit ? t('editProduct') : t('addProduct')}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"><X size={15} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <form id="catalog-product-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <FormInput label={t('name')} placeholder={t('productNamePlaceholder')} error={errors.productName?.message} {...register('productName')} />
            <div className="grid grid-cols-2 gap-4">
              <FormInput label={tCommon('price') ?? 'Unit Price'} type="number" step="0.01" placeholder="0.00" error={errors.unitPrice?.message} {...register('unitPrice')} />
              <FormInput label={t('discountPercent')} type="number" step="0.01" placeholder="0" error={errors.discountPercent?.message} {...register('discountPercent')} />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <FormInput label={t('quantity') ?? 'Quantity'} type="number" placeholder="0" error={errors.quantity?.message} {...register('quantity')} />
              <FormInput label={t('promoQuantity')} type="number" placeholder="0" error={errors.promoQuantity?.message} {...register('promoQuantity')} />
              <FormInput label={t('freeQuantity')} type="number" placeholder="0" error={errors.freeQuantity?.message} {...register('freeQuantity')} />
            </div>
            <FormInput label={t('manufacturer') ?? 'Manufacturer'} placeholder={t('manufacturerPlaceholder')} error={errors.manufacturer?.message} {...register('manufacturer')} />
            <SearchableSelect label={t('currency')} value={currencyValue ?? ''} onChange={(val) => setValue('currency', (val as string) || undefined)} options={CURRENCY_OPTIONS} placeholder={t('currencyPlaceholder')} searchPlaceholder={tCommon('searchPlaceholder')} error={errors.currency?.message} />
            <DatePicker label={t('expiryDate')} value={expiryDate} onChange={(val) => setValue('expiryDate', val as string)} min={todayDateString()} />
          </form>
        </div>
        <div className="px-6 py-4 border-t border-border flex gap-3">
          <Button variant="primary" type="submit" form="catalog-product-form" isLoading={isPending} className="flex-1">{isEdit ? tCommon('saveChanges') : t('addProduct')}</Button>
          <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
        </div>
      </div>
    </div>
  );
}

export default function SupplierCatalogDetailPage() {
  const params = useParams();
  const router = useRouter();
  const t = useTranslations('supplierCatalogs');
  const tCommon = useTranslations('common');
  const id = params?.id as string | undefined;
  const { can } = useAuth();
  const [showDelete, setShowDelete] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showRetry, setShowRetry] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogProduct | null>(null);
  const [deleteItem, setDeleteItem] = useState<CatalogProduct | null>(null);
  const [filePreviewOpen, setFilePreviewOpen] = useState(false);

  const colHelper = createColumnHelper<CatalogProduct>();
  const productColumns = [
    colHelper.accessor('productName', { header: t('name'), cell: (info) => <span className="font-medium">{info.getValue()}</span> }),
    colHelper.accessor('manufacturer', { header: t('manufacturer') ?? 'Manufacturer', cell: (info) => info.getValue() || '—' }),
    colHelper.accessor('unitPrice', {
      header: t('price') ?? 'Price', cell: (info) => {
        const v = info.getValue(); const row = info.row.original; if (v == null) return '—'; return <CurrencyValue value={v} originalCurrency={row.currency ?? 'USD'} />;
      }
    }),
    colHelper.accessor('quantity', { header: t('quantity') ?? 'Qty', cell: (info) => info.getValue() ?? '—' }),
    colHelper.accessor('createdAt', { header: t('createdAt'), cell: (info) => new Date(info.getValue()).toLocaleDateString() }),
  ];

  const { data: item, isLoading, isError, refetch } = useSupplierCatalog(id);
  const { page, pageSize, search, debouncedSearch, setPage, setPageSize, setSearch } = useListState(20, 'createdAt', 'desc');
  const productListFilters = useListFilters();
  const productFilters = useMemo(() => ({
    page, limit: pageSize, search: debouncedSearch || undefined,
    dateField: productListFilters.filters.dateField || undefined,
    dateFrom: productListFilters.filters.dateFrom || undefined,
    dateTo: productListFilters.filters.dateTo || undefined,
  }), [page, pageSize, debouncedSearch, productListFilters.filters]);
  const { data: productsData, isLoading: productsLoading } = useSupplierCatalogProducts(id, productFilters);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const { data: infiniteData, isLoading: infiniteLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteSupplierCatalogProducts(id, { search: debouncedSearch || undefined });
  const { mutate: deleteImport, isPending: isDeleting } = useDeleteSupplierCatalog();
  const { mutate: confirmImport, isPending: isConfirming } = useConfirmSupplierCatalog();
  const { mutate: retryImport, isPending: isRetrying } = useRetrySupplierCatalog();
  const { mutate: deleteProduct, isPending: isDeletingProduct } = useDeleteSupplierCatalogProduct(id!);

  if (isLoading) return <SimplePageSkeleton />; if (isError || !item) return <PageContainer><PageHeader title={t('failedToLoad')} backHref={ROUTES.SUPPLIER_CATALOGS} breadcrumb={[{ label: t('title'), href: ROUTES.SUPPLIER_CATALOGS }, { label: 'Detail' }]} /><div className="flex flex-col items-center justify-center py-20 text-center"><Upload className="text-destructive mb-4" size={48} /><h3 className="text-lg font-semibold mb-2">{t('failedToLoad')}</h3><Button variant="outline" onClick={() => refetch()}>{tCommon('tryAgain')}</Button></div></PageContainer>;

  const totalPages = productsData?.meta?.totalPages ?? 1;
  const totalItems = productsData?.meta?.total;

  return (
    <PageContainer>
      <PageHeader title={item.name} backHref={ROUTES.SUPPLIER_CATALOGS} breadcrumb={[{ label: t('title'), href: ROUTES.SUPPLIER_CATALOGS }, { label: item.name }]} actions={can('catalog.update') ? <ActionMenuCell actions={[
        ...(item.status === 'REVIEW_REQUIRED' ? [{ label: t('confirmCatalog'), onClick: () => setShowConfirm(true) } as const] : []),
        ...(item.status === 'FAILED' ? [{ label: t('retryCatalog'), onClick: () => setShowRetry(true) } as const] : []),
        { label: tCommon('delete'), onClick: () => setShowDelete(true), destructive: true as const },
      ]} /> : undefined} />
      {showConfirm && <ConfirmDialog isOpen={showConfirm} onClose={() => setShowConfirm(false)} onConfirm={() => confirmImport(item.id, { onSuccess: () => setShowConfirm(false) })} title={t('confirmCatalog')} message={t('confirmMessage', { name: item.name })} confirmLabel={tCommon('confirm')} variant="info" isLoading={isConfirming} />}
      {showDelete && <ConfirmDialog isOpen={showDelete} onClose={() => setShowDelete(false)} onConfirm={() => deleteImport(item.id, { onSuccess: () => router.push(ROUTES.SUPPLIER_CATALOGS) })} title={t('deleteCatalog')} message={t('deleteMessage', { name: item.name })} confirmLabel={tCommon('delete')} variant="danger" isLoading={isDeleting} />}
      {showRetry && <ConfirmDialog isOpen={showRetry} onClose={() => setShowRetry(false)} onConfirm={() => retryImport(item.id, { onSuccess: () => setShowRetry(false) })} title={t('retryCatalog')} message={t('retryMessage', { name: item.name })} confirmLabel={tCommon('tryAgain')} variant="info" isLoading={isRetrying} />}
      {item.status === 'FAILED' && can('catalog.update') && (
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
      )}
      <div className="space-y-6">
        <Card>
          <CardHeader title={t('generalInfo')} action={<StatusBadge variant={STATUS_VARIANTS[item.status] ?? 'info'} label={item.status} loading={item.status === 'OCR_PROCESSING' || item.status === 'CLASSIFYING'} />} />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('name')}</span><p className="text-sm mt-0.5">{item.name}</p></div>
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('sourceType')}</span><p className="text-sm mt-0.5">{item.sourceType}</p></div>
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('file')}</span><p className="text-sm mt-0.5">{item.fileName || '—'}</p></div>
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('status')}</span><p className="text-sm mt-0.5">{item.status}</p></div>
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('createdAt')}</span><p className="text-sm mt-0.5">{new Date(item.createdAt).toLocaleDateString()}</p></div>
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('confirmedAt')}</span><p className="text-sm mt-0.5">{item.confirmedAt ? new Date(item.confirmedAt).toLocaleDateString() : '—'}</p></div>
              {item.errorMessage && <div className="sm:col-span-2"><span className="text-xs font-medium text-destructive uppercase tracking-wide">{t('error')}</span><p className="text-sm text-destructive mt-0.5">{item.errorMessage}</p></div>}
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
                      <span className="text-[10px] uppercase">{item.mimeType?.includes('pdf') ? 'PDF' : 'FILE'}</span>
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 min-w-0 flex flex-col gap-2">
                  <h4 className="font-medium text-sm truncate">{item.fileName || 'Catalog file'}</h4>
                  <p className="text-xs text-muted-foreground">{item.mimeType || 'File'} • {new Date(item.createdAt).toLocaleDateString()}</p>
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
            title={`${t('products')} (${totalItems ?? 0})`}
            action={
              can('catalog.update') ? (
                <Button variant="primary" size="sm" leftIcon={<Plus size={15} />} onClick={() => setAddOpen(true)} className="shrink-0">
                  Product
                </Button>
              ) : undefined
            }
          />
          <div className="flex flex-row items-center justify-end gap-2 px-4 sm:px-6 pt-2 pb-0">
            <div className="w-full sm:w-auto pb-2 flex items-center gap-2 flex-1 justify-end sm:flex-none sm:justify-end">
              <SearchWithFilter
                value={search}
                onChange={setSearch}
                placeholder={t('searchPlaceholder') ?? 'Search products...'}
                className="w-full sm:w-72"
                filterOpen={productListFilters.open}
                onFilterOpenChange={(open) => open ? productListFilters.openPopover() : productListFilters.closePopover()}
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
                      onRangeChange={(r) => { productListFilters.setDraftField('dateFrom', r.from); productListFilters.setDraftField('dateTo', r.to); }}
                    />
                  </FilterPopover>
                }
              />
              <div className="flex items-center rounded-md border border-border overflow-hidden shrink-0">
                <button type="button" aria-label="List view" onClick={() => setViewMode('list')} className={`p-2 transition-colors ${viewMode === 'list' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                  <List size={16} />
                </button>
                <button type="button" aria-label="Grid view" onClick={() => setViewMode('grid')} className={`p-2 transition-colors ${viewMode === 'grid' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                  <LayoutGrid size={16} />
                </button>
              </div>
            </div>
          </div>
          <CardContent className="p-0">
            {viewMode === 'list' ? (
              <>
                <DataTable columns={productColumns as never} data={productsData?.data ?? []} isLoading={productsLoading} getRowActions={can('catalog.update') ? (product: CatalogProduct) => [{ label: tCommon('edit'), onClick: () => setEditing(product as CatalogProduct) }, { label: tCommon('delete'), onClick: () => setDeleteItem(product as CatalogProduct), destructive: true }] : undefined} meta={{ onEdit: setEditing }} emptyState={<EmptyState icon={Package} title={search ? t('noMatchingProducts') : t('noProductsYet')} description={search ? t('tryAdjustingSearch') : t('addProductsToCatalog')} />} />
                {totalPages > 1 && <div className="px-4 py-3 border-t border-border"><Pagination currentPage={page} totalPages={totalPages} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} onPageSizeChange={setPageSize} disabled={productsLoading} /></div>}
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
                ) : (() => {
                  const infiniteProducts = infiniteData?.pages.flatMap((p) => p.data) ?? [];
                  if (infiniteProducts.length === 0) {
                    return <EmptyState icon={Package} title={search ? t('noMatchingProducts') : t('noProductsYet')} description={search ? t('tryAdjustingSearch') : t('addProductsToCatalog')} />;
                  }
                  return (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {infiniteProducts.map((p) => (
                          <SupplierProductCard
                            key={p.id}
                            product={p as unknown as import('@/hooks/useSupplierProducts').SupplierProduct}
                            onEdit={can('catalog.update') ? (prod) => setEditing(prod as unknown as CatalogProduct) : undefined}
                            onDelete={can('catalog.update') ? (prod) => setDeleteItem(prod as unknown as CatalogProduct) : undefined}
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
                  );
                })()}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      {addOpen && <CatalogProductSheet catalogId={item.id} isOpen={addOpen} onClose={() => setAddOpen(false)} />}
      {editing && <CatalogProductSheet catalogId={item.id} product={editing as CatalogProduct} isOpen={!!editing} onClose={() => setEditing(null)} />}
      {deleteItem && <ConfirmDialog isOpen={!!deleteItem} onClose={() => setDeleteItem(null)} onConfirm={() => deleteProduct(deleteItem.id, { onSuccess: () => setDeleteItem(null) })} title={t('deleteProduct')} message={t('removeProductMessage', { name: deleteItem.productName })} confirmLabel={tCommon('delete')} variant="danger" isLoading={isDeletingProduct} />}
    </PageContainer>
  );
}
