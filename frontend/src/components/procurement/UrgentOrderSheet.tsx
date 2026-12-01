'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { MapPin, Clock } from 'lucide-react';
import {
  FormSheet,
  FormTextarea,
  Button,
  SearchInput,
  SwitchInput,
} from '@/components/shared';
import { ProductListInput } from '@/components/procurement/ProductListInput';
import {
  urgentOrderSchema,
  type UrgentOrderFormData,
} from '@/schemas/rfq';
import { useCreateRfq, useUpdateRfq, useSendRfq, useRfq, useRfqItems } from '@/hooks/useRFQs';
import {
  useSuppliers,
  useRecentSuppliers,
  type Supplier,
} from '@/hooks/useSuppliers';
import { toast } from '@/lib/toast';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { api } from '@/lib/api';
import { useGetApiErrorMessage } from '@/lib/errors';

type SupplierMode = 'MY' | 'RECENT' | 'SELECT';

/** Suppliers shown in the picker; recent suppliers also carry a last-quoted date. */
type PickerSupplier = Supplier & { lastQuotedAt?: string };

interface UrgentOrderSheetProps {
  onClose: () => void;
  rfqId?: string | null;
  initialSupplierIds?: string[];
  initialItems?: Array<{ productName: string; quantity: number }>;
}

/**
 * Quick-create sheet for urgent requests. Mounted fresh each time it opens
 * (parent renders it conditionally), so form state starts clean.
 */
export function UrgentOrderSheet({ onClose, rfqId, initialSupplierIds, initialItems }: UrgentOrderSheetProps) {
  const t = useTranslations('urgent');
  const tq = useTranslations('quotations');
  const createRfq = useCreateRfq();
  const updateRfq = useUpdateRfq();
  const sendRfq = useSendRfq();
  const { data: rfq } = useRfq(rfqId ?? undefined);
  const { data: rfqItemsData } = useRfqItems(rfqId ?? undefined);
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const { data: mySuppliers = [], isLoading: suppliersLoading } = useSuppliers();
  const { data: recentSuppliers = [] } = useRecentSuppliers(10);
  const [localSending, setLocalSending] = useState(false);

  const [mode, setMode] = useState<SupplierMode>('MY');
  const [supplierSearch, setSupplierSearch] = useState('');
  const hasInitializedRef = useRef(false);

  const { register, handleSubmit, setValue, reset, control, trigger, getValues, formState: { errors } } =
    useForm<UrgentOrderFormData>({
      resolver: zodResolver(urgentOrderSchema),
      defaultValues: {
        items: initialItems && initialItems.length > 0 ? initialItems : [{ productName: '', quantity: 1 }],
        notes: '',
        supplierIds: initialSupplierIds ?? [],
        maxQuotations: 20,
      },
    });

  const selectedSupplierIds = useWatch({ control, name: 'supplierIds' }) || [];
  const maxQuotations = useWatch({ control, name: 'maxQuotations' });

  useEffect(() => {
    if (rfqId && rfq && rfqItemsData) {
      reset({
        items: rfqItemsData.data.map((item) => ({
          productName: item.productName,
          quantity: item.quantity,
          productImageUrl: item.productImageUrl ?? '',
        })),
        notes: rfq.description || '',
        supplierIds: rfq.targetSuppliers || [],
        maxQuotations: rfq.maxQuotations ?? 20,
      });
      hasInitializedRef.current = true;
    }
  }, [rfqId, rfq, rfqItemsData, reset]);

  useEffect(() => {
    if (mySuppliers.length > 0 && !hasInitializedRef.current && !rfqId) {
      // If initialSupplierIds provided (e.g. from org profile), respect it; otherwise pre-select all
      if (initialSupplierIds && initialSupplierIds.length > 0) {
        hasInitializedRef.current = true;
        setValue('supplierIds', initialSupplierIds, { shouldValidate: true });
        return;
      }
      if (initialItems && initialItems.length > 0) {
        // Keep the preselected supplier when items are prefilled from org profile
        // Fall through to handle initialSupplierIds logic below if present
      }
      hasInitializedRef.current = true;
      const ids = mySuppliers.map((s) => s.id);
      // Merge initialSupplierIds if provided but not yet handled (covers case where mySuppliers loaded before initial)
      const finalIds = initialSupplierIds && initialSupplierIds.length > 0 ? Array.from(new Set([...ids.filter((id) => initialSupplierIds.includes(id)), ...initialSupplierIds])) : ids;
      // If we have a specific initial supplier, prioritize it alone
      if (initialSupplierIds && initialSupplierIds.length > 0) {
        setValue('supplierIds', initialSupplierIds, { shouldValidate: true });
      } else {
        setValue('supplierIds', finalIds, { shouldValidate: true });
      }
    }
  }, [mySuppliers, rfqId, setValue, initialSupplierIds, initialItems]);

  // Keep supplierIds/items in sync if initial data changes after mount (e.g. org profile selection)
  useEffect(() => {
    if (initialSupplierIds && initialSupplierIds.length > 0 && !rfqId) {
      setValue('supplierIds', initialSupplierIds, { shouldValidate: true });
    }
  }, [initialSupplierIds, rfqId, setValue]);

  useEffect(() => {
    if (initialItems && initialItems.length > 0 && !rfqId) {
      setValue('items', initialItems, { shouldValidate: true });
    }
  }, [initialItems, rfqId, setValue]);

  const visibleSuppliers = useMemo<PickerSupplier[]>(
    () => (mode === 'RECENT' ? recentSuppliers : mySuppliers),
    [mode, recentSuppliers, mySuppliers],
  );

  // Filter by search
  const filteredSuppliers = useMemo(() => {
    if (!supplierSearch.trim()) return visibleSuppliers;
    const q = supplierSearch.toLowerCase();
    return visibleSuppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.email ?? '').toLowerCase().includes(q) ||
        (s.city ?? '').toLowerCase().includes(q) ||
        (s.country ?? '').toLowerCase().includes(q),
    );
  }, [visibleSuppliers, supplierSearch]);

  const isSelected = (id: string) => selectedSupplierIds.includes(id);

  const toggleSupplier = (id: string) => {
    const next = selectedSupplierIds.includes(id)
      ? selectedSupplierIds.filter((x) => x !== id)
      : [...selectedSupplierIds, id];
    setValue('supplierIds', next, { shouldValidate: true });
  };

  // When mode changes, we no longer drop selections from other tabs!
  const handleModeChange = (newMode: SupplierMode) => {
    setMode(newMode);
    setSupplierSearch('');
  };

  const selectedSuppliers = mySuppliers.filter((s) => isSelected(s.id));

  const supplierSectionRef = useRef<HTMLDivElement>(null);

  const handleInvalid = () => {
    const fieldErrors = (errors as unknown as Record<string, { message?: string }>);
    if (fieldErrors.supplierIds?.message) {
      toast.error(fieldErrors.supplierIds.message);
      supplierSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // focus first checkbox for accessibility
      const firstCb = supplierSectionRef.current?.querySelector<HTMLInputElement>('input[type="checkbox"]');
      firstCb?.focus();
      return;
    }
    // fallback: first error toast + scroll to top
    const firstMsg = Object.values(fieldErrors).find((e) => e?.message)?.message;
    if (firstMsg) toast.error(firstMsg as string);
  };

  const submitForm = async (data: UrgentOrderFormData, status: 'DRAFT' | 'SENT') => {
    const allIds = data.supplierIds;
    // Combine known suppliers so RECENT platform suppliers are not misclassified as external
    const knownSuppliersMap = new Map<string, Supplier>();
    for (const s of [...mySuppliers, ...recentSuppliers]) knownSuppliersMap.set(s.id, s as Supplier);
    const platformIds = Array.from(knownSuppliersMap.values())
      .filter((s) => s.type === 'PLATFORM' && allIds.includes(s.id))
      .map((s) => s.id);
    // Fallback: if classification yields 0 platform but allIds non-empty and suppliers still loading, treat all as supplied (let backend validate)
    const externalIds = allIds.filter((id) => !platformIds.includes(id));

    const basePayload = {
      title: (data.items.length === 0) ? t('urgentOrderTitle') : (data.items.length === 1 ? data.items[0].productName : data.items[0].productName + ' + ' + t('moreProducts', { count: data.items.length - 1 })),
      items: data.items.map((item) => ({
        productName: item.productName,
        quantity: Number(item.quantity),
        ...(item.productImageUrl ? { productImageUrl: item.productImageUrl } : {}),
      })),
      ...(data.notes ? { description: data.notes } : {}),
      supplierIds: platformIds,
      externalSupplierIds: externalIds,
      type: 'URGENT' as const,
      maxQuotations:
        data.maxQuotations !== '' && data.maxQuotations != null
          ? Number(data.maxQuotations)
          : undefined,
    };

    // New urgent order — use POST /rfqs with status
    if (!rfqId) {
      const payload = { ...basePayload, status };
      createRfq.mutate(
        payload as never,
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
            toast.success(status === 'DRAFT' ? tq('draftSaved') : t('createdSuccess', { count: allIds.length }));
            onClose();
          },
        },
      );
      return;
    }

    // Existing draft — saving as draft: PATCH only (keep hook for toasts)
    if (status === 'DRAFT') {
      updateRfq.mutate(
        { id: rfqId, data: basePayload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
            // hook already toasts rfqSaved; ensure draftSaved translation
            onClose();
          },
        },
      );
      return;
    }

    // Existing draft — sending: PATCH fields then POST /rfqs/:id/send
    // Use direct api calls to avoid double toasts and ensure status actually flips to SENT.
    // Previous bug: updateRfq with status=SENT was stripped by backend, toast showed sent but RFQ stayed DRAFT.
    setLocalSending(true);
    try {
      await api.patch(`/api/rfqs/${rfqId}`, basePayload);
      await api.post(`/api/rfqs/${rfqId}/send`, { supplierIds: platformIds, externalSupplierIds: externalIds });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(rfqId) });
      toast.success(t('createdSuccess', { count: allIds.length }));
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err as Error));
    } finally {
      setLocalSending(false);
    }
  };

  // Built when the event fires, not during render: handleInvalid reads a ref.
  const onSubmit = (e?: React.BaseSyntheticEvent) =>
    handleSubmit((data) => submitForm(data, 'SENT'), handleInvalid)(e);
  const handleSaveDraft = (e?: React.BaseSyntheticEvent) =>
    handleSubmit((data) => submitForm(data, 'DRAFT'), handleInvalid)(e);

  const MODES: Array<[SupplierMode, string]> = [
    ['MY', t('supplierMy')],
    ['RECENT', t('supplierRecent')],
    ['SELECT', t('supplierSelect')],
  ];

  const isSubmitting = createRfq.isPending || updateRfq.isPending || sendRfq.isPending || localSending || suppliersLoading;

    return (
    <FormSheet
      title={rfqId ? t('editTitle') : t('createTitle')}
      onClose={onClose}
      onSubmit={onSubmit}
      isSubmitting={isSubmitting}
      submitLabel={isSubmitting ? t('sending') : t('submit')}
      width="w-full max-w-[720px] sm:w-[720px]"
      extraActions={
        <Button variant="secondary" onClick={handleSaveDraft} disabled={isSubmitting}>
          {tq('saveDraft')}
        </Button>
      }
    >

      {/* ── Products ── */}
      <ProductListInput
        mode="minimal"
        control={control}
        register={register}
        errors={errors}
        trigger={trigger}
        getValues={getValues}
        setValue={setValue}
        onProductSelect={(hit) => {
          const id = hit.type === 'PLATFORM' ? hit.organizationId : hit.externalSupplierId;
          if (!id) return;
          const current = (getValues('supplierIds') as string[]) ?? [];
          if (!current.includes(id)) setValue('supplierIds', [...current, id], { shouldValidate: true });
        }}
      />

      <div className="py-4" aria-hidden="true">
        <div className="h-px w-full bg-border/30" />
      </div>

      {/* ── Supplier source & Search ── */}
      <div ref={supplierSectionRef} id="urgent-supplier-section" className={`flex flex-col gap-4 mt-2 rounded-md ${errors.supplierIds ? 'ring-2 ring-destructive/30 p-2 -m-2' : ''}`}>
        <div className="flex flex-wrap items-center gap-4 mb-2">
          {MODES.map(([value, label]) => (
            <label
              key={value}
              className="flex items-center gap-2 cursor-pointer select-none"
            >
              <input
                type="radio"
                name="supplierMode"
                value={value}
                checked={mode === value}
                onChange={() => {
                  handleModeChange(value);
                }}
                className="accent-primary w-4 h-4 shrink-0"
              />
              <span className={`text-sm ${mode === value ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
                {label}
              </span>
            </label>
          ))}
        </div>
        
        <div className="flex flex-col relative">
          <div className="flex justify-end z-10">
            <SearchInput
              placeholder={t('searchSuppliersPlaceholder')}
              value={supplierSearch}
              onChange={setSupplierSearch}
              className="w-48"
            />
          </div>

          {/* ── Supplier list ── */}
          <div className="rounded-md border border-border divide-y divide-border h-64 shrink-0 overflow-y-auto mt-3 [scrollbar-gutter:stable]">
        {filteredSuppliers.length === 0 && (
          <p className="px-3 py-4 text-sm text-muted-foreground text-center">
            {supplierSearch ? t('noSuppliersMatched') : '—'}
          </p>
        )}
        {filteredSuppliers.map((supplier) => {
          const checked = isSelected(supplier.id);
          const location = [supplier.city, supplier.country].filter(Boolean).join(', ');
          return (
            <label
              key={supplier.id}
              className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-muted transition-colors"
            >
              {/* Custom checkbox */}
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  checked
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background'
                }`}
              >
                {checked && (
                  <svg
                    viewBox="0 0 12 12"
                    className="h-3 w-3 fill-none stroke-current stroke-2"
                  >
                    <polyline points="2,6 5,9 10,3" />
                  </svg>
                )}
              </span>
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={() => toggleSupplier(supplier.id)}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground leading-tight truncate">
                  {supplier.name}
                </p>
              <div className="flex items-center gap-2 mt-0.5 flex-1 min-w-0">
                  {location && (
                    <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                      <MapPin size={10} />
                      {location}
                    </span>
                  )}
                  {supplier.email && (
                    <span className="text-xs text-muted-foreground truncate">
                      {supplier.email}
                    </span>
                  )}
                  {mode === 'RECENT' && (supplier as PickerSupplier).lastQuotedAt && (
                    <span className="flex items-center gap-0.5 text-xs text-muted-foreground ml-auto shrink-0">
                      <Clock size={10} />
                      {new Date((supplier as PickerSupplier).lastQuotedAt!).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </label>
          );
        })}
      </div>
        </div>
      </div>

      <div className="-mt-4 space-y-0.5">
        <p className="text-xs text-muted-foreground">
          {t('selectedCount', { count: selectedSuppliers.length })}
        </p>
        {errors.supplierIds && (
          <p className="text-xs text-destructive font-medium">{errors.supplierIds.message}</p>
        )}
      </div>

      <SwitchInput
        label={t('maxQuotations')}
        type="number"
        min={1}
        placeholder="20"
        checked={maxQuotations != null}
        onCheckedChange={(checked) => {
          setValue('maxQuotations', checked ? 20 : undefined, { shouldValidate: true });
        }}
        helperText={t('maxQuotationsHint')}
        error={errors.maxQuotations?.message}
        switchAriaLabel={t('maxQuotations')}
        {...register('maxQuotations', { setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)) })}
      />

      <FormTextarea
        label={t('notes')}
        placeholder={t('notesPlaceholder')}
        rows={2}
        error={errors.notes?.message}
        {...register('notes')}
      />
    </FormSheet>
  );
}
