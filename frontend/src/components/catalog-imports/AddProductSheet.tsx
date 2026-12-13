'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  addCatalogProductSchema,
  type AddCatalogProductInput,
} from '@/schemas/catalog';
import { useAddCatalogProduct, useUpdateCatalogProduct, useCatalogImports } from '@/hooks/useCatalogImports';
import type { CatalogProduct } from '@/hooks/useCatalogImports';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { ProductImageUpload } from '@/components/procurement/ProductImageUpload';
import { DatePicker } from '@/components/ui/date-picker';
import { todayDateString } from '@/lib/expiry';
import { Button } from '@/components/shared/Button';
import { SearchableSelect } from '@/components/shared/SearchableSelect';

interface AddProductSheetProps {
  catalogId: string;
  product?: CatalogProduct | null;
  isOpen: boolean;
  onClose: () => void;
}

export function AddProductSheet({ catalogId, product, isOpen, onClose }: AddProductSheetProps) {
  const t = useTranslations('catalogImports');
  const isEdit = !!product;
  const { mutate: addProduct, isPending: isAddPending } = useAddCatalogProduct(catalogId);
  const { mutate: updateProduct, isPending: isUpdatePending } = useUpdateCatalogProduct(catalogId);
  const isPending = isAddPending || isUpdatePending;

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
    control,
  } = useForm<AddCatalogProductInput>({
    resolver: zodResolver(addCatalogProductSchema) as never,
  });

  const expiryDate = useWatch({ control, name: 'expiryDate' });
  const imageUrlValue = useWatch({ control, name: 'imageUrl' });
  const catalogIdValue = useWatch({ control, name: 'catalogId' });

  const { data: catalogsData } = useCatalogImports({ limit: 100 });
  const catalogOptions = useMemo(() => {
    const rows = ((catalogsData as unknown as { data?: Array<{ id: string; name: string; status: string }> })?.data ?? []) as Array<{ id: string; name: string; status: string }>;
    return rows
      .filter((c) => c.status === 'COMPLETED' || c.status === 'REVIEW_REQUIRED')
      .map((c) => ({ value: c.id, label: c.name }));
  }, [catalogsData]);

  useEffect(() => {
    if (product) {
      setValue('productName', product.productName);
      setValue('description', (product as { description?: string | null }).description ?? '');
      setValue('imageUrl', (product as { imageUrl?: string | null }).imageUrl ?? '');
      setValue('catalogId', product.catalogId ?? '');
      setValue('unitPrice', (product.unitPrice ?? '') as never);
      setValue('ugPercent', (product.ugPercent ?? '') as never);
      setValue('discountPercent', product.discountPercent ?? undefined);
      setValue('quantity', product.quantity ?? undefined);
      setValue('promoQuantity', product.promoQuantity ?? undefined);
      setValue('freeQuantity', product.freeQuantity ?? undefined);
      setValue('manufacturer', product.manufacturer ?? undefined);
      setValue('expiryDate', product.expiryDate ?? undefined);
    } else {
      reset({ productName: '', description: '', imageUrl: '', catalogId: '', unitPrice: undefined as unknown as number } as unknown as AddCatalogProductInput);
    }
  }, [product, setValue, reset]);

  const onSubmit = (data: AddCatalogProductInput) => {
    const cleaned: Record<string, unknown> = {
      ...data,
      description: (data.description as string) || undefined,
      imageUrl: (data.imageUrl as string) || undefined,
      // catalogId only sent on edit when changed via searchable dropdown (like supplier product)
      catalogId: isEdit ? ((data.catalogId as string) || undefined) : undefined,
      expiryDate: data.expiryDate || undefined,
      // currency is always resolved from organization global context — never from sheet
      currency: undefined,
    };
    // For add, backend catalogId comes from URL param; don't send redundant catalogId unless moving
    if (!isEdit) delete cleaned.catalogId;
    if (cleaned.unitPrice === '') delete cleaned.unitPrice;
    if (cleaned.ugPercent === '' || cleaned.ugPercent == null) delete cleaned.ugPercent;
    if (cleaned.discountPercent === '') delete cleaned.discountPercent;
    if (cleaned.quantity === '') delete cleaned.quantity;
    if (cleaned.promoQuantity === '') delete cleaned.promoQuantity;
    if (cleaned.freeQuantity === '') delete cleaned.freeQuantity;
    if (isEdit && product) {
      updateProduct({ productId: product.id, data: cleaned as Partial<AddCatalogProductInput> }, { onSuccess: () => onClose() });
    } else {
      addProduct(cleaned as unknown as AddCatalogProductInput, { onSuccess: () => { reset(); onClose(); } });
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">
            {isEdit ? 'Edit Product' : 'Add Product'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <form id="add-catalog-product-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">Product Name</span>
              <div className={`flex items-stretch rounded-input border overflow-hidden transition-all h-11 ${errors.productName?.message ? 'border-destructive focus-within:ring-2 focus-within:ring-destructive' : 'border-border focus-within:ring-2 focus-within:ring-ring'}`}>
                <div className={`shrink-0 w-11 h-11 border-r relative overflow-hidden p-0 ${errors.productName?.message ? 'border-destructive bg-destructive/5' : 'border-border bg-muted/50'}`}>
                  <ProductImageUpload
                    value={imageUrlValue ?? null}
                    onChange={(url) => setValue('imageUrl', url ?? '', { shouldDirty: true })}
                    compact
                    className="rounded-none border-0 bg-transparent h-full w-full"
                  />
                </div>
                <input
                  placeholder="e.g. Paracetamol 500mg"
                  className="flex-1 min-w-0 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
                  {...register('productName')}
                />
              </div>
              {errors.productName?.message && <p className="text-sm text-destructive">{errors.productName.message}</p>}
              {errors.imageUrl?.message && <p className="text-sm text-destructive">{errors.imageUrl.message}</p>}
            </div>

            <FormTextarea
              label="Description"
              placeholder="Description"
              error={errors.description?.message}
              {...register('description')}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormInput
                label="Unit Price"
                type="number"
                step="0.01"
                placeholder="0.00"
                error={errors.unitPrice?.message}
                {...register('unitPrice')}
              />
              <FormInput
                label="Discount %"
                type="number"
                step="0.01"
                placeholder="0"
                error={errors.discountPercent?.message}
                {...register('discountPercent')}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <FormInput
                label="Quantity"
                type="number"
                placeholder="0"
                error={errors.quantity?.message}
                {...register('quantity')}
              />
              <FormInput
                label="Promo Qty"
                type="number"
                placeholder="0"
                error={errors.promoQuantity?.message}
                {...register('promoQuantity')}
              />
              <FormInput
                label="Free Qty"
                type="number"
                placeholder="0"
                error={errors.freeQuantity?.message}
                {...register('freeQuantity')}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <FormInput
                label={t('ugLabel')}
                type="number"
                step="0.01"
                placeholder="0"
                error={errors.ugPercent?.message as string | undefined}
                {...register('ugPercent')}
              />
              <p className="text-xs text-muted-foreground">{t('ugHint')}</p>
            </div>

            {isEdit && (
              <SearchableSelect
                label="Catalog (optional)"
                value={catalogIdValue ?? ''}
                onChange={(val) => setValue('catalogId', (val as string) || '')}
                options={catalogOptions}
                placeholder="Select catalog"
                searchPlaceholder="Search catalogs..."
                error={errors.catalogId?.message}
              />
            )}

            <FormInput
              label="Manufacturer"
              placeholder="e.g. Pfizer"
              error={errors.manufacturer?.message}
              {...register('manufacturer')}
            />

            <DatePicker
              label="Expiry Date"
              value={expiryDate}
              onChange={(val) => setValue('expiryDate', val)}
              min={todayDateString()}
            />
          </form>
        </div>

        <div className="px-6 py-4 border-t border-border space-y-3">
          <div className="flex items-center gap-3">
            <Button
              variant="primary"
              type="submit"
              form="add-catalog-product-form"
              isLoading={isPending}
              className="flex-1"
            >
              {isEdit ? 'Save Changes' : 'Add Product'}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
