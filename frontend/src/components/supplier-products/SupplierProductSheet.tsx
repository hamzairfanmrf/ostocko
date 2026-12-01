'use client';
import { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { supplierProductSchema, type SupplierProductInput } from '@/schemas/supplier-product';
import { useCreateSupplierProduct, useUpdateSupplierProduct, type SupplierProduct } from '@/hooks/useSupplierProducts';
import { useSupplierCatalogs } from '@/hooks/useSupplierCatalogs';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { ProductImageUpload } from '@/components/procurement/ProductImageUpload';
import { DatePicker } from '@/components/ui/date-picker';
import { todayDateString } from '@/lib/expiry';
import { Button } from '@/components/shared/Button';
import { SearchableSelect } from '@/components/shared/SearchableSelect';

interface Props {
  product?: SupplierProduct | null;
  isOpen: boolean;
  onClose: () => void;
}

export function SupplierProductSheet({ product, isOpen, onClose }: Props) {
  const t = useTranslations('supplierProducts');
  const tCommon = useTranslations('common');
  const isEdit = !!product;
  const { mutate: createProduct, isPending: isCreatePending } = useCreateSupplierProduct();
  const { mutate: updateProduct, isPending: isUpdatePending } = useUpdateSupplierProduct();
  const isPending = isCreatePending || isUpdatePending;

  const { register, handleSubmit, formState: { errors }, reset, setValue, control } = useForm<SupplierProductInput>({
    resolver: zodResolver(supplierProductSchema) as never,
    defaultValues: { isActive: true },
  });

  const expiryDate = useWatch({ control, name: 'expiryDate' }) as string | undefined;
  const catalogIdValue = useWatch({ control, name: 'catalogId' }) as string | undefined;
  const imageUrlValue = useWatch({ control, name: 'imageUrl' }) as string | undefined;
  const isClearanceValue = useWatch({ control, name: 'isClearance' }) as boolean | undefined;

  const { data: catalogsData } = useSupplierCatalogs({ limit: 100 });
  const catalogOptions = useMemo(() => {
    const rows = (catalogsData?.data ?? []) as Array<{ id: string; name: string; status: string }>;
    return rows
      .filter((c) => c.status === 'COMPLETED' || c.status === 'REVIEW_REQUIRED')
      .map((c) => ({ value: c.id, label: c.name }));
  }, [catalogsData]);

  useEffect(() => {
    if (product) {
      setValue('productName', product.productName);
      setValue('description', product.description ?? '');
      setValue('imageUrl', (product as { imageUrl?: string | null }).imageUrl ?? (product as { productImageUrl?: string | null }).productImageUrl ?? '');
      setValue('unitPrice', product.unitPrice ?? '' as unknown as number);
      setValue('discountPercent', product.discountPercent ?? '' as unknown as number);
      setValue('quantity', product.quantity ?? '' as unknown as number);
      setValue('promoQuantity', product.promoQuantity ?? '' as unknown as number);
      setValue('freeQuantity', product.freeQuantity ?? '' as unknown as number);
      setValue('manufacturer', product.manufacturer ?? '');
      setValue('expiryDate', product.expiryDate ?? '');
      setValue('catalogId', (product as { catalogId?: string | null }).catalogId ?? '');
      setValue('isActive', product.isActive);
      setValue('isClearance', product.isClearance ?? false);
      setValue('clearancePrice', product.clearancePrice ?? '' as unknown as number);
    } else {
      reset({ isActive: true, isClearance: false, clearancePrice: '', productName: '', description: '', imageUrl: '', catalogId: '' } as unknown as SupplierProductInput);
    }
  }, [product, setValue, reset]);

  const onSubmit = (data: SupplierProductInput) => {
    const cleaned: Record<string, unknown> = { ...data };
    if (!cleaned.description) cleaned.description = undefined;
    if (!cleaned.imageUrl) cleaned.imageUrl = undefined;
    if (!cleaned.manufacturer) cleaned.manufacturer = undefined;
    if (!cleaned.expiryDate) cleaned.expiryDate = undefined;
    if (!cleaned.catalogId) cleaned.catalogId = undefined;
    if (cleaned.unitPrice === '') cleaned.unitPrice = undefined;
    if (cleaned.discountPercent === '') cleaned.discountPercent = undefined;
    if (cleaned.quantity === '') cleaned.quantity = undefined;
    if (cleaned.promoQuantity === '') cleaned.promoQuantity = undefined;
    if (cleaned.freeQuantity === '') cleaned.freeQuantity = undefined;
    cleaned.isClearance = Boolean(cleaned.isClearance);
    // Switching the deal off clears its price on the server.
    if (!cleaned.isClearance || cleaned.clearancePrice === '') cleaned.clearancePrice = cleaned.isClearance ? undefined : null;
    // currency is auto-resolved from org settings on backend — never send from UI
    cleaned.currency = undefined;
    if (isEdit && product) {
      updateProduct({ id: product.id, data: cleaned as Partial<SupplierProductInput> }, { onSuccess: onClose });
    } else {
      createProduct(cleaned as SupplierProductInput, { onSuccess: () => { reset(); onClose(); } });
    }
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">{isEdit ? t('editProduct') : t('addProduct')}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"><X size={15} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <form id="supplier-product-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t('product')}</span>
              <div className={`flex items-stretch rounded-input border overflow-hidden transition-all h-11 ${errors.productName?.message ? 'border-destructive focus-within:ring-2 focus-within:ring-destructive' : 'border-border focus-within:ring-2 focus-within:ring-ring'}`}>
                <div className={`shrink-0 w-11 h-11 border-r relative overflow-hidden p-0 ${errors.productName?.message ? 'border-destructive bg-destructive/5' : 'border-border bg-muted/50'}`}>
                  <ProductImageUpload value={imageUrlValue ?? null} onChange={(url) => setValue('imageUrl', url ?? '', { shouldDirty: true })} compact className="rounded-none border-0 bg-transparent h-full w-full" />
                </div>
                <input placeholder={t('productNamePlaceholder')} className="flex-1 min-w-0 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground h-11" {...register('productName')} />
              </div>
              {errors.productName?.message && <p className="text-sm text-destructive">{errors.productName.message}</p>}
              {errors.imageUrl?.message && <p className="text-sm text-destructive">{errors.imageUrl.message}</p>}
            </div>
            <FormTextarea label={tCommon('description')} placeholder={tCommon('description')} error={errors.description?.message} {...register('description')} />
            <div className="grid grid-cols-2 gap-4">
              <FormInput label={t('price')} type="number" step="0.01" placeholder="0.00" error={errors.unitPrice?.message} className="h-11" {...register('unitPrice')} />
              <FormInput label={t('discountPercent')} type="number" step="0.01" placeholder="0" error={errors.discountPercent?.message} className="h-11" {...register('discountPercent')} />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <FormInput label={t('quantity')} type="number" placeholder="0" error={errors.quantity?.message} className="h-11" {...register('quantity')} />
              <FormInput label={t('promoQuantity')} type="number" placeholder="0" error={errors.promoQuantity?.message} className="h-11" {...register('promoQuantity')} />
              <FormInput label={t('freeQuantity')} type="number" placeholder="0" error={errors.freeQuantity?.message} className="h-11" {...register('freeQuantity')} />
            </div>
            <SearchableSelect label={t('catalogOptional')} value={catalogIdValue ?? ''} onChange={(val) => setValue('catalogId', (val as string) || '')} options={catalogOptions} placeholder={t('selectCatalog')} searchPlaceholder={t('searchCatalogs')} error={errors.catalogId?.message} />
            <FormInput label={t('manufacturer')} placeholder={t('manufacturerPlaceholder')} error={errors.manufacturer?.message} className="h-11" {...register('manufacturer')} />
            <DatePicker label={t('expiryDate')} value={expiryDate} onChange={(val) => setValue('expiryDate', val as string, { shouldValidate: Boolean(errors.expiryDate) })} min={todayDateString()} />
            {errors.expiryDate?.message && <p className="text-sm text-destructive -mt-3">{errors.expiryDate.message}</p>}
            <div className="rounded-lg border border-border p-3 space-y-3">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" {...register('isClearance')} className="rounded mt-0.5" />
                <span>
                  <span className="font-medium text-foreground">{t('clearanceToggle')}</span>
                  <span className="block text-xs text-muted-foreground">{t('clearanceHint')}</span>
                </span>
              </label>
              {isClearanceValue && (
                <FormInput label={t('clearancePrice')} type="number" step="0.01" placeholder="0.00" error={errors.clearancePrice?.message} className="h-11" {...register('clearancePrice')} />
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register('isActive')} className="rounded" /> {t('visible')}
            </label>
          </form>
        </div>
        <div className="px-6 py-4 border-t border-border flex gap-3">
          <Button variant="primary" type="submit" form="supplier-product-form" isLoading={isPending} className="flex-1">{isEdit ? tCommon('saveChanges') : t('addProduct')}</Button>
          <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
        </div>
      </div>
    </div>
  );
}
