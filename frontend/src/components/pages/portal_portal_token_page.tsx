'use client';

import { use, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Send, ArrowRight, AlertTriangle, Clock, XCircle, CheckCircle, RotateCcw } from 'lucide-react';
import { Card, CardContent } from '@/components/shared/Card';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/shared/Button';
import { SimplePageSkeleton } from '@/components/shared/skeletons';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { Stepper } from '@/components/shared/Stepper';
import { QuotationItemRow, type ItemFormData, buildInitialItems } from '@/components/quotations/QuotationItemRow';
import { ITEM_AVAILABILITY_LABELS } from '@/types/rfq';
import { formatCurrency } from '@/lib/utils';
import { calculateEffectivePricing } from '@/lib/pricing';
import { EXPIRY_DATE_ERROR_MESSAGE, isPastExpiryDate } from '@/lib/expiry';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';
import { API_BASE_URL } from '@/config/api';
import type { RfqItem } from '@/types/rfq';
import {
  usePortalData,
  usePortalSaveDraft,
  usePortalUpdateDraft,
  usePortalSubmit,
  usePortalRevise,
  type PortalData,
  type PortalQuotationItem,
} from '@/hooks/usePortal';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STEP_KEYS = ['overview', 'lineItems', 'deliveryNotes', 'reviewSubmit'] as const;
const STEP_LABELS = ['Overview', 'Line Items', 'Delivery & Notes', 'Review & Submit'] as const;
const MAX_VERSIONS = 5;

// Outer page wrapper — simple centered container, no PageContainer/PageHeader
function PortalPage_Container({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pt-4 pb-8 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildItemsFromExisting(
  rfqItems: PortalData['rfq']['items'],
  quotationItems: PortalQuotationItem[],
  defaultCurrency = '',
): ItemFormData[] {
  return rfqItems.map((rfqItem) => {
    const qi = quotationItems.find((i) => i.rfqItemId === rfqItem.id);
    if (!qi) return buildInitialItems([rfqItem as RfqItem], defaultCurrency)[0];
    return {
      rfqItemId: rfqItem.id,
      unitPrice: String(qi.unitPrice ?? ''),
      discountPercent: qi.discountPercent != null ? String(qi.discountPercent) : '',
      freeUnits: qi.freeQuantity != null ? String(qi.freeQuantity) : '',
      availability: qi.availability ?? 'FULL',
      availableQuantity: qi.availableQuantity != null ? String(qi.availableQuantity) : '',
      expiryDate: qi.expiryDate ? qi.expiryDate.slice(0, 10) : '',
      promoQuantity: qi.promoQuantity != null ? String(qi.promoQuantity) : '',
      moq: qi.moq != null ? String(qi.moq) : '',
      notes: '',
      currency: qi.currency ?? defaultCurrency,
    };
  });
}

function buildItemsFromCatalog(
  rfqItems: PortalData['rfq']['items'],
  catalogMappings: PortalData['catalogMappings'],
  defaultCurrency = '',
): ItemFormData[] {
  return rfqItems.map((rfqItem) => {
    const m = catalogMappings?.find((c) => c.rfqItemId === rfqItem.id);
    if (!m) return buildInitialItems([rfqItem as RfqItem], defaultCurrency)[0];
    return {
      rfqItemId: rfqItem.id,
      unitPrice: String(m.unitPrice ?? ''),
      discountPercent: m.discountPercent != null ? String(m.discountPercent) : '',
      freeUnits: m.freeQuantity != null ? String(m.freeQuantity) : '',
      availability: 'FULL',
      availableQuantity: '',
      expiryDate: '',
      promoQuantity: m.promoQuantity != null ? String(m.promoQuantity) : '',
      moq: '',
      notes: '',
      currency: m.currency ?? defaultCurrency,
    };
  });
}

function tQ(key: string, params?: Record<string, string | number | Date>): string {
  const map: Record<string, string> = {
    requested: 'Requested', unitPrice: 'Unit Price', discount: 'Discount %',
    buy: 'Buy', free: 'Free',
    freeUnits: 'Free Units', availability: 'Availability',
    full: 'Full', partial: 'Partial', unavailable: 'Unavailable',
    availableQty: 'Available Qty', expiryDate: 'Expiry Date', notes: 'Notes',
    moq: 'MOQ', specifications: 'Specifications',
    complete: 'Complete', incomplete: 'Incomplete', collapse: 'Collapse', expand: 'Expand',
    net: 'Net',
    total: 'Total',
    quotationTotal: 'Quotation Total',
    afterDiscountPromo: 'After discount & promo',
    deliverUnits: 'Deliver {units} units',
    freeCount: '{count} free',
    qtyExceedsRequested: 'Cannot exceed requested quantity ({qty})',
    deliveryDateRequired: 'Delivery date is required',
    validUntilRequired: 'Quotation validity date is required',
  };
  const template = map[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}

// ---------------------------------------------------------------------------
// Submitted / review screen
// ---------------------------------------------------------------------------

function SubmittedView({
  data,
  onRevise,
  isRevising,
}: {
  data: PortalData;
  onRevise: () => void;
  isRevising: boolean;
}) {
  const { rfq, quotation, submittedVersionCount } = data;
  const canRevise = submittedVersionCount < MAX_VERSIONS;

  return (
    <PortalPage_Container>
      <div className="space-y-4">
        {/* Success banner */}
        <div className="flex items-start gap-3 p-4 rounded-card bg-success/10 border border-success/30">
          <CheckCircle className="text-success mt-0.5 shrink-0" size={18} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground">
              Quotation submitted to <strong>{rfq.organization.name}</strong>
              {quotation?.version && quotation.version > 1 ? ` (version ${quotation.version})` : ''}.
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {canRevise
                ? `You can revise up to ${MAX_VERSIONS - submittedVersionCount} more time${MAX_VERSIONS - submittedVersionCount !== 1 ? 's' : ''}.`
                : 'Maximum revision limit reached.'}
            </p>
          </div>
          {canRevise && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RotateCcw size={14} />}
              onClick={onRevise}
              isLoading={isRevising}
            >
              Revise
            </Button>
          )}
        </div>

        {quotation && (
          <Card>
            <CardContent className="space-y-6">
              {/* Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Pharmacy</span>
                  <p className="text-sm text-foreground mt-0.5 font-medium">{rfq.organization.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{rfq.rfqNumber}</p>
                </div>
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</span>
                  <div className="mt-1"><StatusBadge variant="success" label="Submitted" dot /></div>
                </div>
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Delivery Date</span>
                  <p className="text-sm text-foreground mt-0.5">
                    {quotation.deliveryDate ? new Date(quotation.deliveryDate).toLocaleDateString() : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Valid Until</span>
                  <p className="text-sm text-foreground mt-0.5">
                    {quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString() : '—'}
                  </p>
                </div>
                {quotation.submittedAt && (
                  <div>
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Submitted At</span>
                    <p className="text-sm text-foreground mt-0.5">{new Date(quotation.submittedAt).toLocaleString()}</p>
                  </div>
                )}
              </div>

              {quotation.notes && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Notes</span>
                  <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{quotation.notes}</p>
                </div>
              )}

              {/* Items table */}
              <div className="overflow-x-auto rounded-card border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Product</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Req. Qty</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Unit Price</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Discount</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Availability</th>
                      <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rfq.items.map((rfqItem) => {
                      const qi = quotation.items.find((i) => i.rfqItemId === rfqItem.id);
                      if (!qi) return null;
                      const price = Number(qi.unitPrice);
                      const disc = qi.discountPercent ? Number(qi.discountPercent) : 0;
                      const total = price * (1 - disc / 100) * rfqItem.quantity;
                      return (
                        <tr key={rfqItem.id} className="border-b border-border last:border-0">
                          <td className="px-4 py-3 font-medium text-foreground">{rfqItem.productName}</td>
                          <td className="px-4 py-3 text-muted-foreground">{rfqItem.quantity}</td>
                          <td className="px-4 py-3 font-mono text-foreground">{formatCurrency(price, qi.currency)}</td>
                          <td className="px-4 py-3 text-foreground">{disc > 0 ? `${disc}% off` : '—'}</td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              variant={qi.availability === 'FULL' ? 'success' : qi.availability === 'PARTIAL' ? 'warning' : 'destructive'}
                              label={ITEM_AVAILABILITY_LABELS[qi.availability]}
                              dot
                            />
                          </td>
                          <td className="px-4 py-3 font-mono text-foreground text-right">{formatCurrency(total, qi.currency)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </PortalPage_Container>
  );
}

// ---------------------------------------------------------------------------
// Wizard — mirrors platform new/page.tsx exactly, minus PageHeader/PageContainer
// ---------------------------------------------------------------------------

function PortalWizard({ token, data }: { token: string; data: PortalData }) {
  const { rfq, supplier, quotation: existingQuotation, catalogMappings } = data;
  const { preferredCurrency } = useCurrencyContext();

  const saveDraftMutation = usePortalSaveDraft(token);
  const updateDraftMutation = usePortalUpdateDraft(token);
  const submitMutation = usePortalSubmit(token);

  const [step, setStep] = useState(0);
  const [draftId, setDraftId] = useState<string | null>(
    existingQuotation?.status === 'DRAFT' ? existingQuotation.id : null,
  );
  const [items, setItems] = useState<ItemFormData[]>([]);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [declineReason, setDeclineReason] = useState('');
  const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const initializedRef = useRef(false);

  // Snapshot of initial values — used for dirty detection
  const [snapshot, setSnapshot] = useState<{
    items: ItemFormData[];
    deliveryDate: string;
    validUntil: string;
    notes: string;
  } | null>(null);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const defaultCurr = preferredCurrency;

    let initialItems: ItemFormData[];
    let initialDeliveryDate = '';
    let initialValidUntil = '';
    let initialNotes = '';

    if (existingQuotation?.status === 'DRAFT' && existingQuotation.items.length > 0) {
      initialItems = buildItemsFromExisting(rfq.items, existingQuotation.items, defaultCurr);
      initialDeliveryDate = existingQuotation.deliveryDate?.slice(0, 10) ?? '';
      initialValidUntil = existingQuotation.validUntil?.slice(0, 10) ?? '';
      initialNotes = existingQuotation.notes ?? '';
    } else if (catalogMappings && catalogMappings.length > 0) {
      initialItems = buildItemsFromCatalog(rfq.items, catalogMappings, defaultCurr);
    } else {
      initialItems = buildInitialItems(rfq.items as RfqItem[], defaultCurr);
    }

    setItems(initialItems);
    setDeliveryDate(initialDeliveryDate);
    setValidUntil(initialValidUntil);
    setNotes(initialNotes);

    // Store snapshot (deep clone so later mutations don't affect it)
    setSnapshot({
      items: initialItems.map((i) => ({ ...i })),
      deliveryDate: initialDeliveryDate,
      validUntil: initialValidUntil,
      notes: initialNotes,
    });
  }, [rfq.items, existingQuotation, catalogMappings, preferredCurrency]);

  // Dirty: true when current form state differs from the initial snapshot
  const isDirty = useMemo(() => {
    if (!snapshot) return false; // not yet initialised
    if (notes !== snapshot.notes) return true;
    if (deliveryDate !== snapshot.deliveryDate) return true;
    if (validUntil !== snapshot.validUntil) return true;
    if (items.length !== snapshot.items.length) return true;
    for (let i = 0; i < items.length; i++) {
      const cur = items[i];
      const org = snapshot.items[i];
      if (!org) return true;
      if (cur.unitPrice !== org.unitPrice) return true;
      if (cur.discountPercent !== org.discountPercent) return true;
      if (cur.freeUnits !== org.freeUnits) return true;
      if (cur.availability !== org.availability) return true;
      if (cur.availableQuantity !== org.availableQuantity) return true;
      if (cur.expiryDate !== org.expiryDate) return true;
      if (cur.promoQuantity !== org.promoQuantity) return true;
      if (cur.moq !== org.moq) return true;
      if (cur.currency !== org.currency) return true;
    }
    return false;
  }, [items, deliveryDate, validUntil, notes, snapshot]);

  const isFirstStep = step === 0;
  const isLastStep = step === STEP_KEYS.length - 1;

  const validateStep = useCallback((): boolean => {
    const newErrors: Record<string, string> = {};
    if (step === 1) {
      items.forEach((item, i) => {
        if (!item.unitPrice || parseFloat(item.unitPrice) <= 0) {
          newErrors[`items.${i}.unitPrice`] = 'Unit price is required';
        }
        const requested = rfq.items[i]?.quantity;
        const checkMax = (value: string, field: string) => {
          if (value && requested && parseInt(value, 10) > requested) {
            newErrors[`items.${i}.${field}`] = tQ('qtyExceedsRequested', { qty: requested });
          }
        };
        checkMax(item.promoQuantity, 'promoQuantity');
        checkMax(item.freeUnits, 'freeUnits');
        checkMax(item.moq, 'moq');
        if (isPastExpiryDate(item.expiryDate)) {
          newErrors[`items.${i}.expiryDate`] = EXPIRY_DATE_ERROR_MESSAGE;
        }
      });
    }
    if (step === 2) {
      if (!deliveryDate) newErrors.deliveryDate = tQ('deliveryDateRequired');
      if (!validUntil) newErrors.validUntil = tQ('validUntilRequired');
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [step, items, rfq, deliveryDate, validUntil]);

  const handleNext = useCallback(() => {
    if (validateStep()) setStep((s) => Math.min(s + 1, STEP_KEYS.length - 1));
  }, [validateStep]);

  const handleBack = useCallback(() => setStep((s) => Math.max(s - 1, 0)), []);

  const buildPayload = useCallback(() => ({
    rfqId: rfq.id,
    notes: notes || undefined,
    deliveryDate: deliveryDate ? new Date(deliveryDate).toISOString() : undefined,
    validUntil: validUntil ? new Date(validUntil).toISOString() : undefined,
    items: items.map((item) => ({
      rfqItemId: item.rfqItemId,
      unitPrice: Math.round(parseFloat(item.unitPrice) * 100) / 100,
      ...(item.discountPercent ? { discountPercent: parseFloat(item.discountPercent) } : {}),
      ...(item.freeUnits ? { freeQuantity: parseInt(item.freeUnits, 10) } : {}),
      ...(item.availableQuantity ? { availableQuantity: parseInt(item.availableQuantity, 10) } : {}),
      ...(item.expiryDate ? { expiryDate: item.expiryDate } : {}),
      ...(item.promoQuantity ? { promoQuantity: parseInt(item.promoQuantity, 10) } : {}),
      ...(item.moq ? { moq: parseInt(item.moq, 10) } : {}),
      ...(item.currency ? { currency: item.currency } : {}),
    })),
  }), [rfq.id, notes, deliveryDate, validUntil, items]);

  const handleSaveDraft = useCallback(() => {
    const payload = buildPayload();
    const resetSnapshot = () => {
      setSnapshot({ items: items.map((i) => ({ ...i })), deliveryDate, validUntil, notes });
    };
    if (draftId) {
      updateDraftMutation.mutate({ quotationId: draftId, data: payload }, { onSuccess: resetSnapshot });
    } else {
      saveDraftMutation.mutate(payload, {
        onSuccess: (result) => { setDraftId(result.id); resetSnapshot(); },
      });
    }
  }, [buildPayload, draftId, saveDraftMutation, updateDraftMutation, items, deliveryDate, validUntil, notes]);

  const handleSaveAndSend = useCallback(async () => {
    setShowSubmitConfirm(false);
    const payload = buildPayload();
    let id = draftId;
    if (!id) {
      const result = await saveDraftMutation.mutateAsync(payload);
      id = result.id;
      setDraftId(id);
    } else {
      await updateDraftMutation.mutateAsync({ quotationId: id, data: payload });
    }
    await submitMutation.mutateAsync(id);
    // Reset snapshot after successful submit so the page re-renders to SubmittedView cleanly
    setSnapshot({ items: items.map((i) => ({ ...i })), deliveryDate, validUntil, notes });
  }, [buildPayload, draftId, saveDraftMutation, updateDraftMutation, submitMutation, items, deliveryDate, validUntil, notes]);

  const handleDecline = useCallback(async () => {
    if (!declineReason.trim()) return;
    setIsDeclining(true);
    try {
      await fetch(`${API_BASE_URL}/api/public/portal/${token}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: declineReason }),
      });
      window.location.reload();
    } catch {
      setIsDeclining(false);
    }
  }, [token, declineReason]);

  const isPendingSave = saveDraftMutation.isPending || updateDraftMutation.isPending;
  const isPendingSend = isPendingSave || submitMutation.isPending;
  // Buttons are disabled when nothing has changed from the initial/last-saved state
  const saveDisabled = !isDirty || isPendingSend;

  return (
    <PortalPage_Container>
      <Card>
        {/* Step indicator */}
        <Stepper
          steps={STEP_LABELS.map((label) => ({ key: label, label }))}
          current={step}
        />

        {/* Step 0: Overview */}
        {step === 0 && (
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Pharmacy</span>
                <p className="text-sm text-foreground mt-0.5 font-medium">{rfq.organization.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{rfq.rfqNumber}</p>
              </div>
              {supplier.contactPerson && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Your Contact</span>
                  <p className="text-sm text-foreground mt-0.5">{supplier.contactPerson}</p>
                  {supplier.contactEmail && <p className="text-xs text-muted-foreground">{supplier.contactEmail}</p>}
                  {supplier.contactPhone && <p className="text-xs text-muted-foreground">{supplier.contactPhone}</p>}
                </div>
              )}
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Response Deadline</span>
                <p className="text-sm text-foreground mt-0.5">
                  {rfq.deadline ? new Date(rfq.deadline).toLocaleDateString() : '—'}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Required Delivery</span>
                <p className="text-sm text-foreground mt-0.5">
                  {rfq.requiredDeliveryDate ? new Date(rfq.requiredDeliveryDate).toLocaleDateString() : '—'}
                </p>
              </div>
            </div>

            {rfq.description && (
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</span>
                <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{rfq.description}</p>
              </div>
            )}

            <div>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Line Items ({rfq.items.length})
              </span>
              <div className="mt-2 overflow-x-auto rounded-card border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Product</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Qty</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Specifications</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rfq.items.map((item) => (
                      <tr key={item.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3 font-medium text-foreground">{item.productName}</td>
                        <td className="px-4 py-3 text-foreground">{item.quantity}</td>
                        <td className="px-4 py-3 text-muted-foreground">{item.specifications ?? '—'}</td>
                        <td className="px-4 py-3 text-muted-foreground">{item.notes ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border-t border-border pt-4">
              <FormTextarea
                label={<>Reason for declining <span className="text-destructive">*</span></>}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Enter reason for declining..."
                rows={2}
              />
            </div>
          </CardContent>
        )}

        {/* Step 1: Line Items */}
        {step === 1 && (
          <CardContent>
            <div className="space-y-6">
              {rfq.items.map((rfqItem, index) => {
                const itemData = items[index] ?? buildInitialItems([rfqItem as RfqItem], preferredCurrency)[0];
                const catalogMapping = catalogMappings?.find((m) => m.rfqItemId === rfqItem.id);
                return (
                  <QuotationItemRow
                    key={rfqItem.id}
                    rfqItem={rfqItem as RfqItem}
                    index={index}
                    data={itemData}
                    errors={errors}
                    t={tQ}
                    catalogProductName={
                      catalogMapping && catalogMapping.productName !== rfqItem.productName
                        ? catalogMapping.productName
                        : undefined
                    }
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

        {/* Step 2: Delivery & Notes */}
        {step === 2 && (
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <DatePicker
                label="Your Delivery Date *"
                value={deliveryDate}
                onChange={(val) => {
                  setDeliveryDate(val);
                  if (errors.deliveryDate) setErrors((prev) => { const next = { ...prev }; delete next.deliveryDate; return next; });
                }}
                placeholder="When can you deliver?"
                error={errors.deliveryDate}
              />
              <DatePicker
                label="Quotation Valid Until *"
                value={validUntil}
                onChange={(val) => {
                  setValidUntil(val);
                  if (errors.validUntil) setErrors((prev) => { const next = { ...prev }; delete next.validUntil; return next; });
                }}
                placeholder="How long is this offer valid?"
                error={errors.validUntil}
              />
            </div>
            <div>
              <FormTextarea
                label="Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add any relevant notes, terms, or conditions..."
                rows={3}
              />
            </div>
          </CardContent>
        )}

        {/* Step 3: Review & Submit */}
        {step === 3 && (
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-muted/30 rounded-card">
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Delivery Date</span>
                <p className="text-sm text-foreground mt-0.5">
                  {deliveryDate ? new Date(deliveryDate).toLocaleDateString() : '—'}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Valid Until</span>
                <p className="text-sm text-foreground mt-0.5">
                  {validUntil ? new Date(validUntil).toLocaleDateString() : '—'}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Product</th>
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Qty</th>
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Unit Price</th>
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Discount</th>
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Availability</th>
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">Expiry Date</th>
                    <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{tQ('net')}</th>
                    <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase">{tQ('total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rfq.items.map((rfqItem, i) => {
                    const itemData = items[i];
                    if (!itemData?.unitPrice) return null;
                    const price = parseFloat(itemData.unitPrice);
                    const discount = itemData.discountPercent ? parseFloat(itemData.discountPercent) : 0;
                    const pricing = calculateEffectivePricing({
                      unitPrice: price,
                      discountPercent: discount,
                      promoQuantity: itemData.promoQuantity ? parseInt(itemData.promoQuantity, 10) : 0,
                      freeUnits: itemData.freeUnits ? parseInt(itemData.freeUnits, 10) : 0,
                      orderedQty: rfqItem.quantity,
                    });
                    const total = pricing.effectiveTotal;
                    const net = price * rfqItem.quantity;
                    const expiry = itemData.expiryDate ? new Date(itemData.expiryDate).toLocaleDateString() : '—';
                    return (
                      <tr key={rfqItem.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3"><span className="font-medium text-foreground">{rfqItem.productName}</span></td>
                        <td className="px-4 py-3 text-muted-foreground">{rfqItem.quantity}</td>
                        <td className="px-4 py-3 font-mono text-foreground">{formatCurrency(price, itemData.currency)}</td>
                        <td className="px-4 py-3 text-foreground">{discount > 0 ? `${discount}% off` : '—'}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            variant={itemData.availability === 'FULL' ? 'success' : itemData.availability === 'PARTIAL' ? 'warning' : 'destructive'}
                            label={ITEM_AVAILABILITY_LABELS[itemData.availability]}
                            dot
                          />
                        </td>
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{expiry}</td>
                        <td className="px-4 py-3 font-mono text-foreground text-right">{formatCurrency(net, itemData.currency)}</td>
                        <td className="px-4 py-3 font-mono text-foreground text-right">{formatCurrency(total, itemData.currency)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-muted/30">
                    <td colSpan={6} className="px-4 py-3.5 text-base font-semibold text-foreground">{tQ('quotationTotal')}</td>
                    <td className="px-4 py-3.5 font-mono text-base font-semibold text-foreground text-right">
                      {formatCurrency(
                        rfq.items.reduce((sum, rfqItem, i) => {
                          const d = items[i];
                          if (!d?.unitPrice) return sum;
                          return sum + parseFloat(d.unitPrice) * rfqItem.quantity;
                        }, 0),
                        items[0]?.currency,
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-base font-bold text-success text-right">
                      {formatCurrency(
                        rfq.items.reduce((sum, rfqItem, i) => {
                          const d = items[i];
                          if (!d?.unitPrice) return sum;
                          const pricing = calculateEffectivePricing({
                            unitPrice: parseFloat(d.unitPrice),
                            discountPercent: d.discountPercent ? parseFloat(d.discountPercent) : 0,
                            promoQuantity: d.promoQuantity ? parseInt(d.promoQuantity, 10) : 0,
                            freeUnits: d.freeUnits ? parseInt(d.freeUnits, 10) : 0,
                            orderedQty: rfqItem.quantity,
                          });
                          return sum + pricing.effectiveTotal;
                        }, 0),
                        items[0]?.currency,
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {notes && (
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Notes</span>
                <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{notes}</p>
              </div>
            )}
          </CardContent>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border">
          <div className="flex items-center gap-2">
            {!isFirstStep && (
              <Button variant="outline" onClick={handleBack}>Back</Button>
            )}
            {isFirstStep && (
              <Button
                variant="destructive"
                onClick={() => setShowDeclineConfirm(true)}
                disabled={!declineReason.trim()}
              >
                Decline RFQ
              </Button>
            )}
            {isLastStep && (
              <Button
                variant="outline"
                onClick={handleSaveDraft}
                isLoading={isPendingSave}
                disabled={saveDisabled}
              >
                Save Draft
              </Button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {isLastStep ? (
              <Button
                leftIcon={<Send size={16} />}
                onClick={() => setShowSubmitConfirm(true)}
                isLoading={isPendingSend}
                disabled={saveDisabled}
              >
                Save & Send
              </Button>
            ) : (
              <Button rightIcon={<ArrowRight size={16} />} onClick={handleNext}>
                Continue
              </Button>
            )}
          </div>
        </div>
      </Card>

      <ConfirmDialog
        isOpen={showDeclineConfirm}
        onClose={() => setShowDeclineConfirm(false)}
        onConfirm={handleDecline}
        title="Decline RFQ"
        message={`Are you sure you want to decline "${rfq.rfqNumber}"? This action cannot be undone.`}
        confirmLabel="Decline"
        variant="danger"
        isLoading={isDeclining}
      />

      <ConfirmDialog
        isOpen={showSubmitConfirm}
        onClose={() => setShowSubmitConfirm(false)}
        onConfirm={handleSaveAndSend}
        title="Submit Quotation"
        message={`Submit your quotation for ${rfq.rfqNumber} to ${rfq.organization.name}?`}
        confirmLabel="Submit"
        variant="info"
        isLoading={isPendingSend}
      />
    </PortalPage_Container>
  );
}

// ---------------------------------------------------------------------------
// Page entry
// ---------------------------------------------------------------------------

interface PortalPageProps {
  params: Promise<{ locale: string; token: string }>;
}

export default function PortalPage({ params }: PortalPageProps) {
  const paramsResolved = use(params);
  const token = paramsResolved.token;
  const { data, isLoading, isError, error } = usePortalData(token);
  const reviseMutation = usePortalRevise(token);

  if (isLoading) {
    return (
      <PortalPage_Container>
        <SimplePageSkeleton />
      </PortalPage_Container>
    );
  }

  if (isError || !data) {
    const msg = error instanceof Error ? error.message : 'Something went wrong';
    const isExpiredOrInvalid = /expired|deadline|invalid|not found/i.test(msg);
    const isDeclined = /declined|responded/i.test(msg);

    return (
      <PortalPage_Container>
        <div className="flex flex-col items-center justify-center py-24 text-center gap-4 max-w-sm mx-auto">
          {isExpiredOrInvalid ? (
            <Clock className="text-muted-foreground" size={48} />
          ) : isDeclined ? (
            <XCircle className="text-muted-foreground" size={48} />
          ) : (
            <AlertTriangle className="text-destructive" size={48} />
          )}
          <div>
            <h2 className="text-lg font-semibold text-foreground mb-1">
              {isExpiredOrInvalid ? 'Link Expired or Invalid' : isDeclined ? 'Already Responded' : 'Unable to Load'}
            </h2>
            <p className="text-sm text-muted-foreground">{msg}</p>
          </div>
        </div>
      </PortalPage_Container>
    );
  }

  // Show review screen when quotation is submitted and no new draft in progress
  const isSubmitted =
    data.quotation?.status === 'SUBMITTED' ||
    (data.quotation == null && data.invitation.status === 'SUBMITTED');

  if (isSubmitted) {
    return (
      <SubmittedView
        data={data}
        onRevise={async () => {
          if (!data.quotation) return;
          await reviseMutation.mutateAsync(data.quotation.id);
        }}
        isRevising={reviseMutation.isPending}
      />
    );
  }

  return <PortalWizard token={token} data={data} />;
}
