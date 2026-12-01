'use client';

import { useCallback, useEffect, useState } from 'react';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { ArrowRight, ScrollText } from 'lucide-react';
import { z } from 'zod';
import { Card, CardContent } from '@/components/shared/Card';
import { Stepper } from '@/components/shared/Stepper';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { Button } from '@/components/shared/Button';
import { WizardSkeleton } from '@/components/shared/skeletons';
import { DatePicker } from '@/components/ui/date-picker';
import { ROUTES } from '@/constants/routes';
import { useCreateRfq, useRfq, useSaveDraftRfq, useSendRfq } from '@/hooks/useRFQs';
import { api } from '@/lib/api';
import { rfqSchema, type RfqFormData } from '@/schemas/rfq';
import { ProductListInput } from './ProductListInput';
import { RfqReviewStep } from './RfqReviewStep';
import type { CatalogMapping } from './CatalogMappingSheet';
import type { RfqItem } from '@/types/rfq';
import { SupplierList } from './SupplierList';
import { useTranslations } from 'next-intl';

const STEP_KEYS = ['rfqDetails', 'lineItems', 'suppliersStep', 'reviewSubmit'] as const;

const detailsSchema = rfqSchema.pick({
  title: true,
  description: true,
  deadline: true,
  requiredDeliveryDate: true,
});

const itemsSchema = rfqSchema.pick({ items: true });

const stepSchemas: (
  | typeof detailsSchema
  | typeof itemsSchema
  | z.ZodObject<Record<string, never>>
  | typeof rfqSchema
)[] = [detailsSchema, itemsSchema, z.object({}), rfqSchema];

function mapRfqToFormData(rfq: {
  title: string;
  description?: string | null;
  deadline?: string | null;
  requiredDeliveryDate?: string | null;
  items: RfqItem[];
}): RfqFormData {
  return {
    title: rfq.title,
    description: rfq.description ?? '',
    deadline: rfq.deadline ? rfq.deadline.slice(0, 10) : '',
    requiredDeliveryDate: rfq.requiredDeliveryDate ? rfq.requiredDeliveryDate.slice(0, 10) : '',
    items: rfq.items.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      specifications: item.specifications ?? '',
      notes: item.notes ?? '',
      productImageUrl: item.productImageUrl ?? '',
    })),
  };
}

interface RfqWizardProps {
  rfqId?: string;
}

export function RfqWizard({ rfqId }: RfqWizardProps) {
  const router = useRouter();
  const t = useTranslations('procurement');
  const tCommon = useTranslations('common');
  const isEdit = !!rfqId;

  const { data: rfq, isLoading, isError, error: fetchError } = useRfq(rfqId);

  const createRfq = useCreateRfq();
  const saveDraft = useSaveDraftRfq();
  const sendRfq = useSendRfq();

  const [step, setStep] = useState(isEdit ? STEP_KEYS.length - 1 : 0);
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
  const [externalSupplierIds, setExternalSupplierIds] = useState<string[]>([]);
  const [catalogMappings, setCatalogMappings] = useState<CatalogMapping[]>([]);

  const [defaultValues] = useState<RfqFormData>(() => ({
    title: '',
    description: '',
    deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    requiredDeliveryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    items: [],
  }));

  const {
    register,
    control,
    handleSubmit,
    trigger,
    getValues,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RfqFormData>({
    resolver: zodResolver(rfqSchema),
    defaultValues,
  });

  // Prefill from org profile product selection (sessionStorage)
  useEffect(() => {
    if (isEdit) return;
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem('rfq_prefill') : null;
      if (!raw) return;
      const parsed = JSON.parse(raw) as { supplierId?: string; items?: Array<{ productName: string; quantity?: number; specifications?: string }> };
      if (parsed?.items && parsed.items.length > 0) {
        const mapped = parsed.items.map((it) => ({
          productName: it.productName,
          quantity: typeof it.quantity === 'number' && it.quantity > 0 ? it.quantity : 1,
          specifications: it.specifications ?? '',
          notes: '',
          productImageUrl: '',
        }));
        setValue('items', mapped, { shouldValidate: false });
        if (mapped.length === 1) {
          setValue('title', mapped[0].productName, { shouldDirty: true });
        } else if (mapped.length > 1) {
          setValue('title', `${mapped[0].productName} + ${mapped.length - 1} more`, { shouldDirty: true });
        }
      }
      if (parsed?.supplierId) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelectedSupplierIds([parsed.supplierId]);
      }
      sessionStorage.removeItem('rfq_prefill');
    } catch {}
  }, [isEdit, setValue]);

  useEffect(() => {
    if (rfq) {
      reset(mapRfqToFormData(rfq));

      // Derive external supplier IDs from the external invitations
      // already included in the RFQ detail response.
      const extIds = rfq.externalInvitations?.map(
        (inv) => inv.externalSupplier?.id,
      ).filter(Boolean) as string[] ?? [];
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExternalSupplierIds(extIds);

      // Restore platform supplier IDs: targetSuppliers minus external IDs.
      if (rfq.targetSuppliers && rfq.targetSuppliers.length > 0) {
        const extIdSet = new Set(extIds);
        const platformIds = rfq.targetSuppliers.filter(
          (id) => !extIdSet.has(id),
        );
        setSelectedSupplierIds(platformIds);
      }

      // Restore catalog mappings from backend for each external invitation.
      const extInvitations = rfq.externalInvitations;
      if (extInvitations && extInvitations.length > 0) {
        const loadMappings = async () => {
          const mappings: CatalogMapping[] = [];
          for (const inv of extInvitations) {
            try {
              const res = await api.get(
                `/api/rfqs/${rfq.id}/external-invitations/${inv.id}/mappings`,
              );
              const items = (Array.isArray(res.data) ? res.data : []) as Array<{
                rfqItemId: string;
                catalogProductId: string;
                productName: string;
                unitPrice: number;
                discountPercent?: number | null;
                quantity?: number | null;
                promoQuantity?: number | null;
                freeQuantity?: number | null;
                manufacturer?: string | null;
                catalogProduct: { catalogId: string };
                rfqItem: { productName: string };
              }>;
              if (items.length > 0) {
                mappings.push({
                  externalSupplierId: inv.externalSupplier.id,
                  externalSupplierName: inv.externalSupplier.name,
                  catalogIds: [
                    ...new Set(items.map((i) => i.catalogProduct.catalogId)),
                  ],
                  mappedItems: items.map((i) => ({
                    rfqItemId: i.rfqItemId,
                    catalogProductId: i.catalogProductId,
                    catalogId: i.catalogProduct.catalogId,
                    rfqItemName: i.rfqItem.productName,
                    catalogProductName: i.productName,
                    unitPrice: i.unitPrice,
                    discountPercent: i.discountPercent,
                    quantity: i.quantity,
                    promoQuantity: i.promoQuantity,
                    freeQuantity: i.freeQuantity,
                    manufacturer: i.manufacturer,
                  })),
                });
              }
            } catch {
              // silently skip — mappings may not exist yet
            }
          }
          setCatalogMappings(mappings);
        };
        loadMappings();
      }
    }
  }, [rfq, reset]);

  const watchTitle = useWatch({ control, name: 'title' });
  const watchItems = useWatch({ control, name: 'items' });
  const watchDeadline = useWatch({ control, name: 'deadline' });
  const watchRequiredDeliveryDate = useWatch({ control, name: 'requiredDeliveryDate' });

  // Convert form items to RfqItem format with temporary IDs for mapping
  const rfqItemsForMapping = useMemo<RfqItem[]>(() => {
    if (rfq?.items) {
      return rfq.items;
    }
    // For new RFQs, create temporary items with index-based IDs
    return (watchItems ?? []).map((item, index) => ({
      id: `temp-${index}`,
      productName: item.productName,
      quantity: item.quantity,
      specifications: item.specifications ?? null,
      notes: item.notes ?? null,
      productImageUrl: item.productImageUrl ?? null,
    }));
  }, [rfq?.items, watchItems]);

  const isLastStep = step === STEP_KEYS.length - 1;
  const isFirstStep = step === 0;

  const canGoNext =
    step === 2
      ? true
      : step === 0
        ? !!watchTitle?.trim()
        : step === 1
          ? (watchItems?.length ?? 0) > 0
          : true;

  const validateStep = useCallback(
    async (stepIndex: number): Promise<boolean> => {
      const schema = stepSchemas[stepIndex];
      if (!schema || !(schema instanceof z.ZodObject) || Object.keys(schema.shape).length === 0) {
        return true;
      }
      const result = schema.safeParse(getValues());
      if (!result.success) {
        const fields = Object.keys(result.error.flatten().fieldErrors);
        for (const field of fields) {
          await trigger(field as keyof RfqFormData);
        }
        return false;
      }
      return true;
    },
    [getValues, trigger],
  );

  const handleNext = useCallback(async () => {
    const valid = await validateStep(step);
    if (!valid) return;
    setStep((s) => Math.min(s + 1, STEP_KEYS.length - 1));
  }, [step, validateStep]);

  const handleBack = useCallback(() => {
    setStep((s) => Math.max(s - 1, 0));
  }, []);

  const buildPayload = useCallback(
    (status?: 'DRAFT' | 'SENT') => {
      const data = getValues();
      
      // Transform catalogMappings to supplierMappings format expected by backend
      const supplierMappings = catalogMappings.map(mapping => ({
        externalSupplierId: mapping.externalSupplierId,
        mappedItems: mapping.mappedItems.map(item => {
          // Find the index of the RFQ item
          const itemIndex = rfqItemsForMapping.findIndex(rfqItem => rfqItem.id === item.rfqItemId);
          
          return {
            itemIndex,
            catalogProductId: item.catalogProductId,
            productName: item.catalogProductName,
            unitPrice: item.unitPrice,
            currency: item.currency ?? undefined,
            discountPercent: item.discountPercent ?? undefined,
            quantity: item.quantity ?? undefined,
            promoQuantity: item.promoQuantity ?? undefined,
            freeQuantity: item.freeQuantity ?? undefined,
            manufacturer: item.manufacturer ?? undefined,
          };
        }),
      }));
      
      return {
        title: data.title,
        description: data.description || undefined,
        deadline: data.deadline ? new Date(data.deadline).toISOString() : undefined,
        requiredDeliveryDate: data.requiredDeliveryDate
          ? new Date(data.requiredDeliveryDate).toISOString()
          : undefined,
        items: data.items.map((item) => ({
          productName: item.productName,
          quantity: item.quantity,
          specifications: item.specifications || undefined,
          notes: item.notes || undefined,
          productImageUrl: item.productImageUrl || undefined,
        })),
        supplierIds: selectedSupplierIds.length > 0 ? selectedSupplierIds : undefined,
        externalSupplierIds: externalSupplierIds.length > 0 ? externalSupplierIds : undefined,
        supplierMappings: supplierMappings.length > 0 ? supplierMappings : undefined,
        ...(status ? { status } : {}),
      };
    },
    [getValues, selectedSupplierIds, externalSupplierIds, catalogMappings, rfqItemsForMapping],
  );

  const handleSave = useCallback(async (_data: RfqFormData) => {
    if (isEdit && rfqId) {
      await saveDraft.mutateAsync({ id: rfqId, data: buildPayload('DRAFT') });
    } else {
      const result = await saveDraft.mutateAsync({ data: buildPayload('DRAFT') });
      if (result?.id) {
        router.push(ROUTES.PROCUREMENT_DETAIL(result.id));
        return;
      }
      router.push(ROUTES.PROCUREMENT);
    }
  }, [isEdit, rfqId, saveDraft, buildPayload, router]);

  const handleSubmitRfq = useCallback(async () => {
    const valid = await validateStep(step);
    if (!valid) return;

    try {
      if (isEdit && rfqId) {
        const updateData = buildPayload('DRAFT');
        delete updateData.status;
        await api.patch(`/api/rfqs/${rfqId}`, updateData);
        // Pass supplier data with send so catalog mappings reach the backend
        const sendPayload: Record<string, unknown> = {};
        const payload = buildPayload('SENT');
        if (payload.supplierIds) sendPayload.supplierIds = payload.supplierIds;
        if (payload.externalSupplierIds) sendPayload.externalSupplierIds = payload.externalSupplierIds;
        if (payload.supplierMappings) sendPayload.supplierMappings = payload.supplierMappings;
        await sendRfq.mutateAsync({ id: rfqId, data: sendPayload });
        router.push(ROUTES.PROCUREMENT_DETAIL(rfqId));
      } else {
        const result = await createRfq.mutateAsync(buildPayload('SENT'));
        if (result?.id) {
          router.push(ROUTES.PROCUREMENT_DETAIL(result.id));
          return;
        }
        router.push(ROUTES.PROCUREMENT);
      }
    } catch {
      // submission error handled by mutation onError
    }
  }, [step, validateStep, buildPayload, isEdit, rfqId, sendRfq, createRfq, router]);

  const isDrafting = saveDraft.isPending;
  const isSending = createRfq.isPending || saveDraft.isPending || sendRfq.isPending;

  if (isEdit && isLoading) {
    return <WizardSkeleton />;
  }

  if (isEdit && isError) {
    return (
      <Card>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <ScrollText className="text-destructive mb-4" size={48} />
            <h3 className="text-lg font-semibold text-foreground mb-2">{t('failedToLoad')}</h3>
            <p className="text-muted-foreground mb-6 max-w-md">
              {fetchError instanceof Error ? fetchError.message : t('unexpectedError')}
            </p>
            <Button variant="outline" onClick={() => router.push(ROUTES.PROCUREMENT)}>
              {t('backToProcurement')}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        {/* Step indicator */}
        <Stepper
          steps={STEP_KEYS.map((key) => ({ key, label: t(key) }))}
          current={step}
          onStepClick={(i) => setStep(i)}
          canGoTo={(i) => isEdit || i <= step}
        />

        {/* Step content */}
        {step === 0 && (
          <CardContent className="space-y-4">
            <div className="flex flex-col lg:flex-row gap-4 items-start">
              <div className="flex-1 w-full min-w-0">
                <FormInput
                  id="rfq-title"
                  label={t('titleLabel')}
                  placeholder={t('titlePlaceholder')}
                  autoComplete="off"
                  error={errors.title?.message}
                  {...register('title')}
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-4 w-full lg:w-auto shrink-0">
                <div className="flex-1 sm:flex-initial sm:w-[200px]">
                  <DatePicker
                    label={t('responseDeadline')}
                    value={watchDeadline}
                    onChange={(val) => setValue('deadline', val, { shouldDirty: true })}
                    error={errors.deadline?.message}
                  />
                </div>
                <div className="flex-1 sm:flex-initial sm:w-[200px]">
                  <DatePicker
                    label={t('requiredDeliveryDate')}
                    value={watchRequiredDeliveryDate}
                    onChange={(val) => setValue('requiredDeliveryDate', val, { shouldDirty: true })}
                    error={errors.requiredDeliveryDate?.message}
                  />
                </div>
              </div>
            </div>
            <FormTextarea
              id="wizard-description"
              label={t('descriptionLabel')}
              placeholder={t('descriptionPlaceholderOptional')}
              className="min-h-[100px]"
              error={errors.description?.message}
              {...register('description')}
            />
          </CardContent>
        )}

        {step === 1 && (
          <CardContent>
            <ProductListInput
              mode="full"
              control={control}
              register={register}
              errors={errors}
              trigger={trigger}
              getValues={getValues}
              setValue={setValue}
              disabled={isSubmitting}
              isEditing={isEdit}
              onProductSelect={(hit, index) => {
                if (hit.type === 'PLATFORM' && hit.organizationId) {
                  setSelectedSupplierIds((prev) => (prev.includes(hit.organizationId!) ? prev : [...prev, hit.organizationId!]));
                } else if (hit.type === 'EXTERNAL' && hit.externalSupplierId) {
                  setExternalSupplierIds((prev) => (prev.includes(hit.externalSupplierId!) ? prev : [...prev, hit.externalSupplierId!]));
                  // Auto-map external catalog product to this RFQ item
                  const rfqItemId = rfqItemsForMapping[index]?.id ?? `temp-${index}`;
                  setCatalogMappings((prev) => {
                    const existingIdx = prev.findIndex((m) => m.externalSupplierId === hit.externalSupplierId);
                    const mappedItem = {
                      rfqItemId,
                      catalogProductId: hit.id,
                      catalogId: hit.catalogId!,
                      rfqItemName: hit.productName,
                      catalogProductName: hit.productName,
                      unitPrice: hit.unitPrice ?? 0,
                      manufacturer: hit.manufacturer ?? undefined,
                    };
                    if (existingIdx >= 0) {
                      const copy = [...prev];
                      const existing = copy[existingIdx];
                      // avoid duplicate mapping for same rfqItem
                      if (!existing.mappedItems.some((mi) => mi.rfqItemId === rfqItemId)) {
                        copy[existingIdx] = {
                          ...existing,
                          catalogIds: Array.from(new Set([...existing.catalogIds, hit.catalogId!])),
                          mappedItems: [...existing.mappedItems, mappedItem],
                        };
                      }
                      return copy;
                    }
                    return [
                      ...prev,
                      {
                        externalSupplierId: hit.externalSupplierId!,
                        externalSupplierName: hit.externalSupplierName ?? 'External',
                        catalogIds: [hit.catalogId!],
                        mappedItems: [mappedItem],
                      },
                    ];
                  });
                }
              }}
            />
          </CardContent>
        )}

        {step === 2 && (
          <CardContent>
            <SupplierList
              selectedIds={selectedSupplierIds}
              onChange={setSelectedSupplierIds}
              externalSupplierIds={externalSupplierIds}
              onExternalChange={setExternalSupplierIds}
              catalogMappings={catalogMappings}
              onCatalogMappingsChange={setCatalogMappings}
              rfqItems={rfqItemsForMapping}
            />
          </CardContent>
        )}

        {step === 3 && (
          <CardContent>
            <RfqReviewStep 
              data={getValues()} 
              selectedSupplierIds={selectedSupplierIds}
              externalSupplierIds={externalSupplierIds}
              catalogMappings={catalogMappings}
            />
          </CardContent>
        )}

        {/* Footer */}
        <div className="flex flex-col gap-3 px-4 py-4 border-t border-border sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            {!isFirstStep && (
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={isSending || isDrafting}
                className="flex-1 sm:flex-none"
              >
                {t('back')}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              isLoading={isDrafting}
              disabled={isSending}
              onClick={handleSubmit(handleSave)}
              className="flex-1 sm:flex-none"
            >
              {isEdit ? tCommon('saveChanges') : t('saveDraft')}
            </Button>
          </div>
          <div className="flex">
            {isLastStep ? (
              <Button
                type="button"
                isLoading={isSending}
                disabled={isDrafting}
                onClick={handleSubmit(handleSubmitRfq)}
                className="w-full sm:w-auto"
              >
                {isEdit ? t('saveAndSend') : t('createAndSend')}
              </Button>
            ) : (
              <Button
                type="button"
                rightIcon={<ArrowRight size={16} />}
                disabled={!canGoNext || isSending || isDrafting}
                onClick={handleNext}
                className="w-full sm:w-auto"
              >
                {tCommon('next')}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
