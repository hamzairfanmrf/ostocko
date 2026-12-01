'use client';

import { useState, useCallback } from 'react';
import {
  type UseFormRegister,
  type FieldErrors,
  type Control,
  type UseFormTrigger,
  type FieldValues,
  type Path,
  type PathValue,
  type UseFormGetValues,
  type UseFormSetValue,
} from 'react-hook-form';
import { useFieldArray, useWatch } from 'react-hook-form';
import { Plus, Trash2, Package } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ProductImageUpload } from './ProductImageUpload';
import { ProductSearchInput } from '@/components/shared/ProductSearchInput';
import { useTranslations } from 'next-intl';
import { useMediaQuery } from '@/hooks/useMediaQuery';

interface ProductListInputProps<T extends FieldValues> {
  control: Control<T>;
  register: UseFormRegister<T>;
  errors: FieldErrors<T>;
  trigger?: UseFormTrigger<T>;
  getValues: UseFormGetValues<T>;
  setValue?: UseFormSetValue<T>;
  disabled?: boolean;
  isEditing?: boolean;
  mode: 'minimal' | 'full';
  onProductSelect?: (hit: import('@/hooks/useProductSearch').ProductSearchHit, index: number) => void;
}

interface FullItem {
  productName: string;
  quantity: number;
  specifications: string;
  notes: string;
  productImageUrl: string;
}

interface MinimalItem {
  productName: string;
  quantity: number;
  productImageUrl: string;
}

type NewItem = FullItem | MinimalItem;

const emptyFullItem: FullItem = {
  productName: '',
  quantity: 1,
  specifications: '',
  notes: '',
  productImageUrl: '',
};

const emptyMinimalItem: MinimalItem = {
  productName: '',
  quantity: 1,
  productImageUrl: '',
};

interface ProductItemsError {
  root?: { message?: string };
  [index: number]: Record<string, { message?: string }> | undefined;
}

export function ProductListInput<T extends FieldValues>({
  control,
  register,
  errors,
  trigger,
  getValues,
  setValue,
  disabled = false,
  isEditing = false,
  mode,
  onProductSelect,
}: ProductListInputProps<T>) {
  const t = useTranslations('procurement');
  // We type-cast the name to any here because `items` is heavily nested in T
  const { fields, append, remove } = useFieldArray({ control, name: 'items' as unknown as never });
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const isDesktop = useMediaQuery('(min-width: 640px)');

  const isMinimal = mode === 'minimal';
  const watchedItems = useWatch({ control, name: 'items' as unknown as never }) as unknown as NewItem[] | undefined;

  const handleAdd = useCallback(async () => {
    if (fields.length > 0 && trigger) {
      const lastIndex = fields.length - 1;
      const valid = await trigger([
        `items.${lastIndex}.productName` as Path<T>,
        `items.${lastIndex}.quantity` as Path<T>,
      ]);
      if (!valid) return;
    }
    append((isMinimal ? { ...emptyMinimalItem } : { ...emptyFullItem }) as unknown as never);
  }, [append, fields.length, trigger, isMinimal]);

  const handleConfirmRemove = useCallback(() => {
    if (removeIndex !== null) {
      remove(removeIndex);
      setRemoveIndex(null);
    }
  }, [removeIndex, remove]);

  const handleRemoveClick = useCallback((index: number) => {
    const currentItems = (getValues('items' as Path<T>) ?? []) as NewItem[];
    const item = currentItems[index];
    if (!isEditing || !item?.productName || item.productName.trim() === '') {
      // If creating new, or product name is empty, remove immediately without confirmation
      remove(index);
    } else {
      setRemoveIndex(index);
    }
  }, [getValues, remove, isEditing]);

  const getError = (index: number, field: string) => {
    const itemsError = errors.items as unknown as ProductItemsError | undefined;
    if (!itemsError || !itemsError[index]) return undefined;
    return itemsError[index]?.[field]?.message;
  };

  return (
    <div className="space-y-3">
      {(errors.items as unknown as ProductItemsError | undefined)?.root?.message && (
        <p className="text-destructive text-sm">{(errors.items as unknown as ProductItemsError | undefined)?.root?.message}</p>
      )}

      {fields.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground border border-dashed border-border rounded-card">
          <Package size={32} className="mx-auto mb-2 opacity-50" />
          <p className="text-sm mb-4">{t('noItemsAddedYet')}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Plus size={14} />}
            onClick={handleAdd}
            disabled={disabled}
          >
            {t('addFirstItem')}
          </Button>
        </div>
      ) : (
        <>
          {/* Mobile card list (sm+) */}
          {!isDesktop ? (
          <div className="space-y-3">
            {fields.map((field, index) => (
              <div
                key={field.id}
                className={mode === 'full' ? 'rounded-card border border-border p-3' : 'py-1'}
              >
                <div className="flex gap-2 items-start min-w-0">
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <label htmlFor={`item-${field.id}-name`} className="text-sm font-medium text-foreground">{t("productName")}</label>
                    <div className={`flex items-stretch rounded-input border overflow-hidden transition-all duration-fast h-11 min-w-0 ${getError(index, 'productName') ? 'border-destructive focus-within:ring-destructive focus-within:ring-2' : 'border-border focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0'}`}>
                      {setValue && (
                        <div className={`shrink-0 w-11 h-11 border-r relative overflow-hidden p-0 ${getError(index, 'productName') ? 'border-destructive bg-destructive/5' : 'border-border bg-muted/50'}`}>
                          <ProductImageUpload
                            value={watchedItems?.[index]?.productImageUrl ?? null}
                            onChange={(url) => setValue(`items.${index}.productImageUrl` as Path<T>, (url ?? '') as unknown as PathValue<T, Path<T>>, { shouldDirty: true })}
                            disabled={disabled}
                            compact
                            className="rounded-none border-0 bg-transparent h-full w-full"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <ProductSearchInput
                          value={watchedItems?.[index]?.productName ?? ''}
                          onChange={(v) => setValue?.(`items.${index}.productName` as Path<T>, v as unknown as PathValue<T, Path<T>>, { shouldDirty: true, shouldValidate: true })}
                          onSelect={(hit) => onProductSelect?.(hit, index)}
                          placeholder={t("productPlaceholder")}
                          disabled={disabled}
                          embedded
                        />
                      </div>
                    </div>
                    {getError(index, 'productName') && (
                      <p className="text-destructive text-sm mt-1">{getError(index, 'productName')}</p>
                    )}
                  </div>
                  <div className="w-[66px] sm:w-[72px] shrink-0">
                    <FormInput id={`item-${field.id}-qty`} type="number" min={1} step={1} label={t("qty")} placeholder={t("quantityPlaceholder")} disabled={disabled} error={getError(index, 'quantity')} className="h-11 text-sm px-2" {...register(`items.${index}.quantity` as Path<T>, { valueAsNumber: true })} />
                  </div>
                  {fields.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveClick(index)}
                      disabled={disabled}
                      className="shrink-0 mt-6 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label={`${t('removeItem')} ${index + 1}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                {mode === 'full' && (
                  <div className="mt-2">
                    <FormInput id={`item-${field.id}-specs`} label={t("specifications")} placeholder={t("optional")} disabled={disabled} className="h-11" {...register(`items.${index}.specifications` as Path<T>)} />
                  </div>
                )}

                {mode === 'full' && (
                <div className="mt-2">
                  <FormInput id={`item-${field.id}-notes`} label={t("notes")} placeholder={t("optional")} disabled={disabled} className="h-11" {...register(`items.${index}.notes` as Path<T>)} />
                </div>
                )}
              </div>
            ))}
          </div>
          ) : (
          /* Desktop view (mobile hidden, sm+) */
          mode === 'minimal' ? (
            <div className="hidden sm:flex flex-col space-y-2">
              {fields.map((field, index) => (
                <div key={field.id} className="flex items-start gap-3 w-full min-w-0">
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className={`flex items-stretch rounded-input border overflow-hidden transition-all duration-fast h-11 min-w-0 ${getError(index, 'productName') ? 'border-destructive focus-within:ring-destructive focus-within:ring-2' : 'border-border focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0'}`}>
                      {setValue && (
                        <div className={`shrink-0 w-11 h-11 border-r relative overflow-hidden p-0 ${getError(index, 'productName') ? 'border-destructive bg-destructive/5' : 'border-border bg-muted/50'}`}>
                          <ProductImageUpload
                            value={watchedItems?.[index]?.productImageUrl ?? null}
                            onChange={(url) => setValue(`items.${index}.productImageUrl` as Path<T>, (url ?? '') as unknown as PathValue<T, Path<T>>, { shouldDirty: true })}
                            disabled={disabled}
                            compact
                            className="rounded-none border-0 bg-transparent h-full w-full"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <ProductSearchInput
                          value={watchedItems?.[index]?.productName ?? ''}
                          onChange={(v) => setValue?.(`items.${index}.productName` as Path<T>, v as unknown as PathValue<T, Path<T>>, { shouldDirty: true, shouldValidate: true })}
                          onSelect={(hit) => onProductSelect?.(hit, index)}
                          placeholder={t("productPlaceholder")}
                          disabled={disabled}
                          embedded
                        />
                      </div>
                    </div>
                    {getError(index, 'productName') && (
                      <p className="text-destructive text-sm mt-1">{getError(index, 'productName')}</p>
                    )}
                  </div>
                  <div className="w-[88px] sm:w-[100px] shrink-0">
                    <FormInput type="number" min={1} step={1} placeholder={t("quantityPlaceholder")} disabled={disabled} error={getError(index, 'quantity')} className="h-11" {...register(`items.${index}.quantity` as Path<T>, { valueAsNumber: true })} />
                  </div>
                  {fields.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveClick(index)}
                      disabled={disabled}
                      className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label={`${t('removeItem')} ${index + 1}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
          <div className="hidden sm:block overflow-x-auto -mx-1">
            <table className="w-full border-collapse">
              {mode === 'full' && (
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide w-[35%] min-w-[200px]">
                      {t('productName')}
                    </th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide w-[110px] min-w-[110px]">
                      {t('qty')}
                    </th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide hidden sm:table-cell min-w-[120px]">
                      {t('specifications')}
                    </th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide hidden lg:table-cell min-w-[120px]">
                      {t('notes')}
                    </th>
                    <th className="px-3 py-2 w-10" />
                  </tr>
                </thead>
              )}
              <tbody>
                {fields.map((field, index) => (
                  <tr key={field.id} className={`${mode === 'full' ? 'border-b border-border last:border-b-0' : ''} transition-colors`}>
                    <td className={`${mode === 'full' ? 'px-2 py-1' : 'py-1 pr-2 w-full'} align-top`}>
                      <div className="flex flex-col">
                        <div className={`flex items-stretch rounded-input border overflow-hidden transition-all duration-fast min-w-0 h-11 ${getError(index, 'productName') ? 'border-destructive focus-within:ring-destructive focus-within:ring-2' : 'border-border focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0'}`}>
                          {setValue && (
                            <div className={`shrink-0 w-11 h-11 border-r relative overflow-hidden p-0 ${getError(index, 'productName') ? 'border-destructive bg-destructive/5' : 'border-border bg-muted/50'}`}>
                              <ProductImageUpload
                                value={watchedItems?.[index]?.productImageUrl ?? null}
                                onChange={(url) => setValue(`items.${index}.productImageUrl` as Path<T>, (url ?? '') as unknown as PathValue<T, Path<T>>, { shouldDirty: true })}
                                disabled={disabled}
                                compact
                                className="rounded-none border-0 bg-transparent h-full w-full p-0"
                              />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <ProductSearchInput
                              value={watchedItems?.[index]?.productName ?? ''}
                              onChange={(v) => setValue?.(`items.${index}.productName` as Path<T>, v as unknown as PathValue<T, Path<T>>, { shouldDirty: true, shouldValidate: true })}
                              onSelect={(hit) => onProductSelect?.(hit, index)}
                              placeholder={t("productPlaceholder")}
                              disabled={disabled}
                              embedded
                            />
                          </div>
                        </div>
                        {getError(index, 'productName') && (
                          <p className="text-destructive text-sm mt-1">{getError(index, 'productName')}</p>
                        )}
                      </div>
                    </td>
                    <td className={`${mode === 'full' ? 'px-2 py-1' : 'py-1 pr-2 w-[88px]'} align-top`}>
                      <FormInput type="number" min={1} step={1} placeholder={t("quantityPlaceholder")} disabled={disabled} error={getError(index, 'quantity')} className="h-11" {...register(`items.${index}.quantity` as Path<T>, { valueAsNumber: true })} />
                    </td>
                    {mode === 'full' && (
                      <>
                        <td className="hidden px-2 py-1 align-top sm:table-cell">
                          <FormInput placeholder={t("optional")} disabled={disabled} className="h-11" {...register(`items.${index}.specifications` as Path<T>)} />
                        </td>
                        <td className="hidden px-2 py-1 align-top lg:table-cell">
                          <FormInput placeholder={t("optional")} disabled={disabled} className="h-11" {...register(`items.${index}.notes` as Path<T>)} />
                        </td>
                      </>
                    )}
                    <td className={`${mode === 'full' ? 'px-2 py-1' : 'py-1 pr-2 last:pr-0'} align-top`}>
                      {fields.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveClick(index)}
                          disabled={disabled}
                          className="mt-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                          aria-label={`${t('removeItem')} ${index + 1}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )
          )}
        </>
      )}

      {fields.length > 0 && (
        <button
          type="button"
          onClick={handleAdd}
          disabled={disabled}
          className="flex items-center justify-center gap-1 w-full text-sm font-medium text-primary hover:text-primary/80 transition-colors mt-2 py-2 disabled:opacity-50"
        >
          <Plus size={14} />
          {t('addItem')}
        </button>
      )}

      <ConfirmDialog
        isOpen={removeIndex !== null}
        onClose={() => setRemoveIndex(null)}
        onConfirm={handleConfirmRemove}
        title={t('removeItem')}
        message={t('confirmRemoveItem')}
        confirmLabel={t('remove')}
        variant="warning"
      />
    </div>
  );
}
