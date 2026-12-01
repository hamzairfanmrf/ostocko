'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { Send, ArrowRight, ShoppingCart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent } from '@/components/shared/Card';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/shared/Button';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { WizardSkeleton } from '@/components/shared/skeletons';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DataTable } from '@/components/shared/DataTable';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { ROUTES } from '@/constants/routes';
import { useRfq } from '@/hooks/useRFQs';
import { useQuotation, useUpdateDraft, useUpdateAndSend } from '@/hooks/useQuotations';
import { useSaveDraft, useCreateAndSend } from '@/hooks/useQuotations';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import { useAuth } from '@/lib/auth';
import { ITEM_AVAILABILITY_LABELS } from '@/types/rfq';
import { api } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { calculateEffectivePricing } from '@/lib/pricing';
import { EXPIRY_DATE_ERROR_MESSAGE, isPastExpiryDate } from '@/lib/expiry';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';
import { Stepper } from '@/components/shared/Stepper';
import { QuotationItemRow, ItemFormData, buildInitialItems } from './QuotationItemRow';
import { UrgentQuotationSheet } from './UrgentQuotationSheet';
import { rfqItemColumns } from '@/app/[locale]/(dashboard)/app/procurement/[id]/columns';

const STEP_KEYS = ['overview', 'lineItems', 'deliveryNotes', 'reviewSubmit'] as const;

function isSingleItemRfq(rfq: { items: unknown[] }): boolean {
  return rfq.items.length === 1;
}

function toDateInput(d: string | null | undefined) {
  if (!d) return '';
  try {
    return new Date(d).toISOString().split('T')[0];
  } catch {
    return '';
  }
}

type Mode = 'create' | 'edit';

export function QuotationWizard({ mode }: { mode: Mode }) {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const t = useTranslations('quotations');
  const tp = useTranslations('procurement');
  const { can } = useAuth();
  const canSubmitQuotation = can('quotation.create');
  const { preferredCurrency } = useCurrencyContext();

  const isEdit = mode === 'edit';
  const id = isEdit ? (params?.id as string | undefined) : undefined;
  const rfqIdFromQuery = !isEdit ? searchParams.get('rfqId') : null;

  const { data: quotation, isLoading: quoteLoading } = useQuotation(isEdit ? id : undefined);
  const rfqId = isEdit ? quotation?.rfqId : rfqIdFromQuery ?? undefined;
  const { data: rfq, isLoading: rfqLoading } = useRfq(rfqId ?? undefined);

  // Mutations - conditional based on mode
  const saveDraftMutation = useSaveDraft();
  const createAndSendMutation = useCreateAndSend();
  const updateDraftMutation = useUpdateDraft();
  const updateAndSendMutation = useUpdateAndSend();

  const { data: entitlement } = useEntitlementCheck(!isEdit ? 'quotation' : undefined as unknown as string);
  const isBlocked = !isEdit && entitlement ? !entitlement.allowed || entitlement.limitReached : false;
  const [paywallOpen, setPaywallOpen] = useState(false);

  useEffect(() => {
    if (isBlocked) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPaywallOpen(true);
    }
  }, [isBlocked]);

  const [step, setStep] = useState(0);
  const [items, setItems] = useState<ItemFormData[]>([]);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [isDeclining, setIsDeclining] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const initializedRef = useRef(false);

  // Init items – conditional logic for create vs edit
  useEffect(() => {
    if (isEdit) {
      if (quotation && rfq && !initializedRef.current) {
        setItems(
          rfq.items.map((rfqItem) => {
            const existing = quotation.items.find((qi) => qi.rfqItemId === rfqItem.id);
            return {
              rfqItemId: rfqItem.id,
              unitPrice: existing?.unitPrice?.toString() ?? '',
              discountPercent: existing?.discountPercent?.toString() ?? '',
              freeUnits: existing?.freeUnits?.toString() ?? '',
              availability: existing?.availability ?? 'FULL',
              availableQuantity: existing?.availableQuantity?.toString() ?? '',
              expiryDate: toDateInput(existing?.expiryDate),
              promoQuantity: existing?.promoQuantity?.toString() ?? '',
              moq: existing?.moq?.toString() ?? '',
              notes: existing?.notes ?? '',
              currency: existing?.currency ?? preferredCurrency,
            };
          }),
        );
        setDeliveryDate(toDateInput(quotation.deliveryDate));
        setValidUntil(toDateInput(quotation.validUntil));
        setNotes(quotation.notes ?? '');
        initializedRef.current = true;
      }
    } else {
      if (rfq && !initializedRef.current && rfq.items.length > 0) {
        setItems(buildInitialItems(rfq.items, preferredCurrency));
        initializedRef.current = true;
      }
    }
  }, [quotation, rfq, preferredCurrency, isEdit]);

  // Edit-only: version limit & redirect if not DRAFT
  const MAX_QUOTATION_VERSIONS = 5;
  const atMaxVersion = isEdit && quotation && quotation.status === 'DRAFT' && quotation.version >= MAX_QUOTATION_VERSIONS;

  useEffect(() => {
    if (isEdit && quotation && quotation.status !== 'DRAFT') {
      router.replace(ROUTES.QUOTATION_DETAIL(id!));
    }
  }, [quotation, id, router, isEdit]);

  const isFirstStep = step === 0;
  const isLastStep = step === STEP_KEYS.length - 1;

  const MAX_PRICE = 99_999_999.99;
  const MAX_QTY = 2_147_483_647;

  const validateStep = useCallback((): boolean => {
    const newErrors: Record<string, string> = {};
    if (step === 1) {
      items.forEach((item, i) => {
        const price = parseFloat(item.unitPrice);
        if (!item.unitPrice || Number.isNaN(price) || price < 0.01) {
          newErrors[`items.${i}.unitPrice`] = t('unitPriceRequired');
        } else if (price > MAX_PRICE) {
          newErrors[`items.${i}.unitPrice`] = `Price cannot exceed ${MAX_PRICE.toLocaleString()}`;
        }
        if (item.discountPercent) {
          const d = parseFloat(item.discountPercent);
          if (Number.isNaN(d) || d < 0 || d > 100) {
            newErrors[`items.${i}.discountPercent`] = 'Discount must be between 0 and 100%';
          }
        }
        const checkIntField = (value: string, field: string, label: string) => {
          if (!value) return;
          const n = Number(value);
          if (!Number.isInteger(n)) {
            newErrors[`items.${i}.${field}`] = `${label} must be a whole number`;
          } else if (n < 0) {
            newErrors[`items.${i}.${field}`] = `${label} cannot be negative`;
          } else if (n > MAX_QTY) {
            newErrors[`items.${i}.${field}`] = `${label} cannot exceed ${MAX_QTY.toLocaleString()}`;
          }
        };
        checkIntField(item.promoQuantity, 'promoQuantity', 'Promo quantity');
        checkIntField(item.freeUnits, 'freeUnits', 'Free units');
        checkIntField(item.moq, 'moq', 'MOQ');
        checkIntField(item.availableQuantity, 'availableQuantity', 'Available quantity');
        if (!item.availability) {
          newErrors[`items.${i}.availability`] = 'Availability is required';
        }
        const requested = rfq?.items[i]?.quantity;
        const checkExceedsRequested = (value: string, field: string) => {
          if (value && requested && parseInt(value, 10) > requested) {
            newErrors[`items.${i}.${field}`] = t('qtyExceedsRequested', { qty: requested });
          }
        };
        checkExceedsRequested(item.promoQuantity, 'promoQuantity');
        checkExceedsRequested(item.freeUnits, 'freeUnits');
        checkExceedsRequested(item.moq, 'moq');
        if (item.expiryDate) {
          const d = new Date(item.expiryDate);
          if (Number.isNaN(d.getTime())) {
            newErrors[`items.${i}.expiryDate`] = 'Expiry date must be a valid date';
          } else if (isPastExpiryDate(item.expiryDate)) {
            newErrors[`items.${i}.expiryDate`] = EXPIRY_DATE_ERROR_MESSAGE;
          }
        }
      });
    }
    if (step === 2) {
      if (!deliveryDate) newErrors.deliveryDate = t('deliveryDateRequired');
      else if (Number.isNaN(new Date(deliveryDate).getTime())) newErrors.deliveryDate = 'Delivery date must be a valid date';
      if (!validUntil) newErrors.validUntil = t('validUntilRequired');
      else if (Number.isNaN(new Date(validUntil).getTime())) newErrors.validUntil = 'Valid until date must be a valid date';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [step, items, rfq, t, deliveryDate, validUntil]);

  const handleNext = useCallback(() => {
    if (validateStep()) setStep((s) => Math.min(s + 1, STEP_KEYS.length - 1));
  }, [validateStep]);

  const handleBack = useCallback(() => setStep((s) => Math.max(s - 1, 0)), []);

  const handleDecline = useCallback(async () => {
    const targetRfqId = isEdit ? rfq?.id : rfqId;
    if (!targetRfqId || !declineReason.trim()) return;
    setIsDeclining(true);
    try {
      await api.post(`/api/rfqs/${targetRfqId}/decline`, { reason: declineReason });
      router.push(ROUTES.PROCUREMENT);
    } catch (e) {
      setIsDeclining(false);
      const { toast } = await import('@/lib/toast');
      const msg = e instanceof Error ? e.message : 'Failed to decline';
      toast.error(msg);
    }
  }, [rfq, rfqId, declineReason, router, isEdit]);

  const mapItems = useCallback(
    () =>
      items.map((item) => ({
        rfqItemId: item.rfqItemId,
        unitPrice: Math.round(parseFloat(item.unitPrice) * 100) / 100,
        ...(item.discountPercent ? { discountPercent: parseFloat(item.discountPercent) } : {}),
        ...(item.freeUnits ? { freeQuantity: parseInt(item.freeUnits, 10), freeUnits: parseInt(item.freeUnits, 10) } : {}),
        ...(item.availableQuantity ? { availableQuantity: parseInt(item.availableQuantity, 10) } : {}),
        ...(item.expiryDate ? { expiryDate: item.expiryDate } : {}),
        ...(item.promoQuantity ? { promoQuantity: parseInt(item.promoQuantity, 10) } : {}),
        ...(item.moq ? { moq: parseInt(item.moq, 10) } : {}),
        ...(item.notes ? { notes: item.notes } : {}),
        ...(item.currency ? { currency: item.currency } : {}),
      })),
    [items],
  );

  const handleSaveDraft = useCallback(() => {
    if (isEdit) {
      if (!id || !quotation) return;
      updateDraftMutation.mutate(
        { id, data: { deliveryDate: deliveryDate || undefined, validUntil: validUntil || undefined, notes: notes || undefined, items: mapItems() } },
        { onSuccess: () => router.push(ROUTES.QUOTATION_DETAIL(id)) },
      );
    } else {
      if (!rfqId) return;
      saveDraftMutation.mutate(
        { rfqId, deliveryDate: deliveryDate || undefined, validUntil: validUntil || undefined, notes: notes || undefined, items: mapItems() },
        { onSuccess: (result) => router.push(ROUTES.QUOTATION_DETAIL(result.id)) },
      );
    }
  }, [isEdit, id, quotation, rfqId, deliveryDate, validUntil, notes, mapItems, updateDraftMutation, saveDraftMutation, router]);

  const handleSaveAndSend = useCallback(() => {
    if (isEdit) {
      if (!id || !quotation) return;
      updateAndSendMutation.mutate(
        {
          id,
          data: {
            ...(quotation.version ? { version: quotation.version } : {}),
            deliveryDate: deliveryDate || undefined,
            validUntil: validUntil || undefined,
            notes: notes || undefined,
            items: mapItems(),
          },
        },
        { onSuccess: () => router.push(ROUTES.QUOTATION_DETAIL(id)) },
      );
    } else {
      if (!rfqId) return;
      createAndSendMutation.mutate(
        { rfqId, deliveryDate: deliveryDate || undefined, validUntil: validUntil || undefined, notes: notes || undefined, items: mapItems() },
        { onSuccess: (result) => router.push(ROUTES.QUOTATION_DETAIL(result.id)) },
      );
    }
  }, [isEdit, id, quotation, rfqId, deliveryDate, validUntil, notes, mapItems, updateAndSendMutation, createAndSendMutation, router]);

  const isPendingSave = isEdit
    ? updateDraftMutation.isPending || updateAndSendMutation.isPending
    : saveDraftMutation.isPending || createAndSendMutation.isPending;

  const isLoading = isEdit ? quoteLoading || rfqLoading : rfqLoading;
  const stepLabels = [t('overview'), t('lineItems'), t('deliveryNotes'), t('reviewSubmit')];

  // ---- Guards ----
  if (!isEdit && !rfqId) {
    return (
      <PageContainer>
        <PageHeader title={t('newQuotation')} breadcrumb={[{ label: t('title'), href: ROUTES.QUOTATIONS }, { label: t('newQuotation') }]} backHref={ROUTES.PROCUREMENT} />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ShoppingCart className="text-muted-foreground mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('noRfqSelected')}</h3>
          <p className="text-muted-foreground mb-6 max-w-md">{t('noRfqSelectedDesc')}</p>
          <Button onClick={() => router.push(ROUTES.PROCUREMENT)}>{t('browseRfqs')}</Button>
        </div>
      </PageContainer>
    );
  }

  if (isEdit && !id) {
    return (
      <PageContainer>
        <PageHeader title={t('edit')} backHref={ROUTES.QUOTATIONS} />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ShoppingCart className="text-muted-foreground mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('quotationNotFound')}</h3>
          <Button variant="outline" onClick={() => router.push(ROUTES.QUOTATIONS)}>{t('backToQuotations')}</Button>
        </div>
      </PageContainer>
    );
  }

  if (isLoading) return <WizardSkeleton />;

  if (!rfq || (isEdit && !quotation)) {
    return (
      <PageContainer>
        <PageHeader title={isEdit ? t('edit') : t('newQuotation')} breadcrumb={[{ label: t('title'), href: ROUTES.QUOTATIONS }, { label: isEdit ? t('edit') : t('newQuotation') }]} backHref={ROUTES.QUOTATIONS} />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ShoppingCart className="text-destructive mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{isEdit ? t('quotationOrRfqNotFound') : t('rfqNotFound')}</h3>
          <Button variant="outline" onClick={() => router.push(isEdit ? ROUTES.QUOTATIONS : ROUTES.PROCUREMENT)}>{isEdit ? t('backToQuotations') : t('browseRfqs')}</Button>
        </div>
      </PageContainer>
    );
  }

  if (atMaxVersion) {
    return (
      <PageContainer>
        <PageHeader title={t('editWithRfq', { rfqNumber: rfq.rfqNumber })} description={rfq.title} breadcrumb={[{ label: t('title'), href: ROUTES.QUOTATIONS }, { label: t('edit') }]} backHref={ROUTES.QUOTATIONS} />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <ShoppingCart className="text-muted-foreground mb-4" size={48} />
            <h3 className="text-lg font-semibold text-foreground mb-2">{t('maximumVersionsReached')}</h3>
            <p className="text-muted-foreground mb-6 max-w-md">{t('maximumVersionsDesc', { count: MAX_QUOTATION_VERSIONS })}</p>
            <Button variant="outline" onClick={() => router.push(ROUTES.QUOTATION_DETAIL(id!))}>{t('viewQuotation')}</Button>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  if (!isEdit && rfq.type === 'URGENT' && isSingleItemRfq(rfq)) {
    return <UrgentQuotationSheet rfq={rfq} />;
  }

  const headerTitle = isEdit ? t('editWithRfq', { rfqNumber: rfq.rfqNumber }) : t('newWithRfq', { rfqNumber: rfq.rfqNumber });

  return (
    <PageContainer>
      <PageHeader title={headerTitle} description={rfq.title} backHref={ROUTES.QUOTATIONS} breadcrumb={[{ label: t('title'), href: ROUTES.QUOTATIONS }, { label: isEdit ? t('edit') : t('newQuotation') }]} />

      <Card>
        <Stepper steps={stepLabels.map((label) => ({ key: label, label }))} current={step} />

        {step === 0 && (
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('pharmacy')}</span>
                <p className="text-sm text-foreground mt-0.5 font-medium">
                  <OrgIdentityPopover orgId={rfq.organization?.id} name={rfq.organization?.name}>
                    <span>{rfq.organization?.name ?? '\u2014'}</span>
                  </OrgIdentityPopover>
                </p>
              </div>
              {rfq.createdBy && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('requestedBy')}</span>
                  <p className="text-sm text-foreground mt-0.5">{rfq.createdBy.firstName} {rfq.createdBy.lastName}</p>
                  <p className="text-xs text-muted-foreground">{rfq.createdBy.email}</p>
                </div>
              )}
              {rfq.organization?.email && <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('emailLabel')}</span><p className="text-sm text-foreground mt-0.5">{rfq.organization.email}</p></div>}
              {rfq.organization?.phone && <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('phoneLabel')}</span><p className="text-sm text-foreground mt-0.5">{rfq.organization.phone}</p></div>}
              {rfq.organization?.address && <div className="sm:col-span-2"><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('address')}</span><p className="text-sm text-foreground mt-0.5">{rfq.organization.address}</p></div>}
              {rfq.organization?.city && <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('city')}</span><p className="text-sm text-foreground mt-0.5">{rfq.organization.city}</p></div>}
              {rfq.organization?.country && <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('country')}</span><p className="text-sm text-foreground mt-0.5">{rfq.organization.country}</p></div>}
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('responseDeadline')}</span><p className="text-sm text-foreground mt-0.5">{rfq.deadline ? new Date(rfq.deadline).toLocaleDateString() : '\u2014'}</p></div>
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('requiredDelivery')}</span><p className="text-sm text-foreground mt-0.5">{rfq.requiredDeliveryDate ? new Date(rfq.requiredDeliveryDate).toLocaleDateString() : '\u2014'}</p></div>
            </div>
            {rfq.description && <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('descriptionLabel')}</span><p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{rfq.description}</p></div>}
            <div>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('lineItemsWithCount', { count: rfq.items.length })}</span>
              <div className="mt-2 border border-border rounded-card overflow-hidden"><DataTable columns={rfqItemColumns} data={rfq.items} meta={{ t: tp }} /></div>
            </div>
            <div className="border-t border-border pt-4">
              <FormTextarea label={<>{t('reasonForDeclining')} <span className="text-destructive">*</span></>} value={declineReason} onChange={(e) => setDeclineReason(e.target.value)} placeholder={t('declineReasonPlaceholder')} rows={2} />
            </div>
          </CardContent>
        )}

        {step === 1 && (
          <CardContent>
            <div className="space-y-6">
              {rfq.items.map((rfqItem, index) => {
                const itemData = items[index] ?? buildInitialItems([rfqItem])[0];
                const itemComplete = isEdit ? !!itemData.unitPrice && parseFloat(itemData.unitPrice) > 0 : false;
                return (
                  <QuotationItemRow
                    key={rfqItem.id}
                    rfqItem={rfqItem}
                    index={index}
                    data={itemData}
                    errors={errors}
                    t={t}
                    {...(isEdit ? { defaultCollapsed: itemComplete } : {})}
                    onChange={(field, value) => {
                      setItems((prev) => {
                        const next = [...prev];
                        next[index] = { ...next[index], [field]: value };
                        return next;
                      });
                      setErrors((prev) => {
                        const copy = { ...prev };
                        delete copy[`items.${index}.${field}`];
                        return copy;
                      });
                    }}
                  />
                );
              })}
            </div>
          </CardContent>
        )}

        {step === 2 && (
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <DatePicker label={`${t('yourDeliveryDate')} *`} value={deliveryDate} onChange={(val) => { setDeliveryDate(val); if (errors.deliveryDate) setErrors((prev) => { const next = { ...prev }; delete next.deliveryDate; return next; }); }} placeholder={t('whenDeliver')} error={errors.deliveryDate} />
              <DatePicker label={`${t('howLongValid')} *`} value={validUntil} onChange={(val) => { setValidUntil(val); if (errors.validUntil) setErrors((prev) => { const next = { ...prev }; delete next.validUntil; return next; }); }} placeholder={t('howLongValid')} error={errors.validUntil} />
            </div>
            <div><FormTextarea label={t('notesOptional')} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('notesPlaceholder')} rows={3} /></div>
          </CardContent>
        )}

        {step === 3 && (
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-muted/30 rounded-card">
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('deliveryDate')}</span><p className="text-sm text-foreground mt-0.5">{deliveryDate ? new Date(deliveryDate).toLocaleDateString() : '\u2014'}</p></div>
              <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('validUntil')}</span><p className="text-sm text-foreground mt-0.5">{validUntil ? new Date(validUntil).toLocaleDateString() : '\u2014'}</p></div>
            </div>
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border bg-muted/30"><th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{tp('product')}</th><th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{tp('qty')}</th><th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{t('unitPrice')}</th><th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{t('discount')}</th><th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{t('availability')}</th><th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{t('expiryDate')}</th><th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{t('net')}</th><th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{t('total')}</th></tr></thead>
                <tbody>
                  {rfq.items.map((rfqItem, i) => {
                    const itemData = items[i];
                    if (!itemData || !itemData.unitPrice) return null;
                    const price = parseFloat(itemData.unitPrice);
                    const discount = itemData.discountPercent ? parseFloat(itemData.discountPercent) : 0;
                    const pricing = calculateEffectivePricing({ unitPrice: price, discountPercent: discount, promoQuantity: itemData.promoQuantity ? parseInt(itemData.promoQuantity, 10) : 0, freeUnits: itemData.freeUnits ? parseInt(itemData.freeUnits, 10) : 0, orderedQty: rfqItem.quantity });
                    const total = pricing.effectiveTotal;
                    const net = price * rfqItem.quantity;
                    const expiry = itemData.expiryDate ? new Date(itemData.expiryDate).toLocaleDateString() : '\u2014';
                    return (
                      <tr key={rfqItem.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3"><span className="font-medium text-foreground">{rfqItem.productName}</span></td>
                        <td className="px-4 py-3 text-muted-foreground">{rfqItem.quantity}</td>
                        <td className="px-4 py-3 font-mono text-foreground">{formatCurrency(price, itemData.currency)}</td>
                        <td className="px-4 py-3 text-foreground">{discount > 0 ? (t('discountOff', { percent: discount }) as string) : '\u2014'}</td>
                        <td className="px-4 py-3"><StatusBadge variant={itemData.availability === 'FULL' ? 'success' : itemData.availability === 'PARTIAL' ? 'warning' : 'destructive'} label={t(`availability${itemData.availability.charAt(0) + itemData.availability.slice(1).toLowerCase()}` as never) !== `availability${itemData.availability.charAt(0) + itemData.availability.slice(1).toLowerCase()}` ? t(`availability${itemData.availability.charAt(0) + itemData.availability.slice(1).toLowerCase()}` as never) : (ITEM_AVAILABILITY_LABELS[itemData.availability] ?? itemData.availability)} dot /></td>
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{expiry}</td>
                        <td className="px-4 py-3 font-mono text-foreground text-right">{formatCurrency(net, itemData.currency)}</td>
                        <td className="px-4 py-3 font-mono text-foreground text-right">{formatCurrency(total, itemData.currency)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-muted/30">
                    <td colSpan={6} className="px-4 py-3.5 text-base font-semibold text-foreground">{t('quotationTotal')}</td>
                    <td className="px-4 py-3.5 font-mono text-base font-semibold text-foreground text-right">{formatCurrency(rfq.items.reduce((sum, rfqItem, i) => { const d = items[i]; if (!d?.unitPrice) return sum; return sum + parseFloat(d.unitPrice) * rfqItem.quantity; }, 0), items[0]?.currency)}</td>
                    <td className="px-4 py-3.5 font-mono text-base font-bold text-success text-right">{formatCurrency(rfq.items.reduce((sum, rfqItem, i) => { const d = items[i]; if (!d?.unitPrice) return sum; const pricing = calculateEffectivePricing({ unitPrice: parseFloat(d.unitPrice), discountPercent: d.discountPercent ? parseFloat(d.discountPercent) : 0, promoQuantity: d.promoQuantity ? parseInt(d.promoQuantity, 10) : 0, freeUnits: d.freeUnits ? parseInt(d.freeUnits, 10) : 0, orderedQty: rfqItem.quantity }); return sum + pricing.effectiveTotal; }, 0), items[0]?.currency)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {notes && <div><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('notes')}</span><p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{notes}</p></div>}
          </CardContent>
        )}

        <div className="flex items-center justify-between px-6 py-4 border-t border-border">
          <div className="flex items-center gap-2">
            {!isFirstStep && <Button variant="outline" onClick={handleBack}>{t('back')}</Button>}
            {isFirstStep && <Button variant="destructive" onClick={() => setShowDeclineConfirm(true)} disabled={!declineReason.trim()}>{t('declineRfq')}</Button>}
            {canSubmitQuotation && isLastStep && <Button variant="outline" onClick={handleSaveDraft} isLoading={isEdit ? updateDraftMutation.isPending : saveDraftMutation.isPending} disabled={isPendingSave}>{t('saveDraft')}</Button>}
          </div>
          <div className="flex items-center gap-3">
            {isLastStep ? (canSubmitQuotation ? <Button leftIcon={<Send size={16} />} onClick={handleSaveAndSend} isLoading={isPendingSave}>{t('saveAndSend')}</Button> : null) : <Button rightIcon={<ArrowRight size={16} />} onClick={handleNext}>{t('continue')}</Button>}
          </div>
        </div>
      </Card>

      {showDeclineConfirm && (
        <ConfirmDialog isOpen={showDeclineConfirm} onClose={() => setShowDeclineConfirm(false)} onConfirm={handleDecline} title={t('declineRfq')} message={t('declineRfqConfirmMessage', { rfqNumber: rfq.rfqNumber })} confirmLabel={t('decline')} variant="danger" isLoading={isDeclining} />
      )}

      {!isEdit && <PaywallModal isOpen={paywallOpen} onClose={() => { setPaywallOpen(false); router.push(ROUTES.PROCUREMENT); }} feature="quotation" intent="create" />}
    </PageContainer>
  );
}
