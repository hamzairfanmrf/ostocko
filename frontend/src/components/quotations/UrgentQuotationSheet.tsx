'use client';

import { useState, useMemo, useCallback, memo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  FormSheet,
  FormInput,
} from '@/components/shared';
import { InlineNotice } from '@/components/shared/InlineNotice';
import { DatePicker } from '@/components/ui/date-picker';
import { ROUTES } from '@/constants/routes';
import type { Rfq, RfqItem, Quotation } from '@/types/rfq';
import { urgentQuotationSchema } from '@/schemas/rfq';
import { useCreateAndSend, useReviseAndSend, useQuotation } from '@/hooks/useQuotations';
import { useRfqItems } from '@/hooks/useRFQs';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { ChevronDown } from 'lucide-react';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { calculateEffectivePricing } from '@/lib/pricing';
import { todayDateString } from '@/lib/expiry';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';
import { formatCurrency } from '@/lib/utils';

interface UrgentQuotationSheetProps {
  rfq: Rfq;
  onClose?: () => void;
  viewMode?: boolean;
  /** When set, the sheet opens in revise mode — pre-fills from this quotation and uses revise+send. */
  reviseFrom?: { id: string; version: number };
}

interface ItemFormState {
  unitPrice: string;
  expiryDate: string;
  discountPercent: string;
  promoQuantity: string;
  freeUnits: string;
}

const EMPTY_ITEM: ItemFormState = {
  unitPrice: '',
  expiryDate: '',
  discountPercent: '',
  promoQuantity: '',
  freeUnits: '',
};

function toDateInput(d: string | null | undefined) {
  if (!d) return '';
  try {
    return new Date(d).toISOString().split('T')[0];
  } catch {
    return '';
  }
}

function initializeItems(rfqItems: RfqItem[], quotationData: Quotation | undefined): ItemFormState[] {
  if (!rfqItems || rfqItems.length === 0) return [];

  if (quotationData?.items && quotationData.items.length > 0) {
    return rfqItems.map((rfqItem) => {
      const qItem = quotationData.items.find((i) => i.rfqItemId === rfqItem.id);
      if (!qItem) return { ...EMPTY_ITEM };
      return {
        unitPrice: qItem.unitPrice?.toString() || '',
        expiryDate: toDateInput(qItem.expiryDate),
        discountPercent: qItem.discountPercent?.toString() || '',
        promoQuantity: qItem.promoQuantity?.toString() || '',
        freeUnits: qItem.freeUnits?.toString() || '',
      };
    });
  }

  return rfqItems.map(() => ({ ...EMPTY_ITEM }));
}

const UrgentItemCard = memo(function UrgentItemCard({
  rfqItem,
  index,
  data,
  unitPriceError,
  discountError,
  expiryError,
  onUpdate,
  currency,
  tq,
  tProcurement,
  viewMode,
}: {
  rfqItem: RfqItem;
  data: ItemFormState;
  unitPriceError?: string;
  discountError?: string;
  expiryError?: string;
  onUpdate: (index: number, patch: Partial<ItemFormState>) => void;
  index: number;
  currency: string;
  tq: ReturnType<typeof useTranslations>;
  tProcurement: ReturnType<typeof useTranslations>;
  viewMode?: boolean;
}) {
  const tqCommon = useTranslations('quotations');
  const [collapsed, setCollapsed] = useState(false);
  const isComplete = !!data.unitPrice && !!data.expiryDate && parseFloat(data.unitPrice) > 0;

  const price = parseFloat(data.unitPrice || '0');
  const orderedQty = rfqItem.quantity;
  const discount = data.discountPercent ? parseFloat(data.discountPercent) : 0;
  const buyQty = data.promoQuantity ? parseInt(data.promoQuantity, 10) : 0;
  const freeQty = data.freeUnits ? parseInt(data.freeUnits, 10) : 0;

  const pricing = isComplete
    ? calculateEffectivePricing({
        unitPrice: price,
        discountPercent: discount,
        promoQuantity: buyQty,
        freeUnits: freeQty,
        orderedQty,
      })
    : null;
  const net = isComplete ? price * orderedQty : 0;

  return (
    <div className="border border-border rounded-card bg-card overflow-hidden">
      {/* Card header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-border bg-muted/40">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="flex items-start gap-2 text-left flex-1 min-w-0"
          >
            <ChevronDown
              size={18}
              className={`shrink-0 mt-1 text-muted-foreground transition-transform duration-200 ${collapsed ? '-rotate-90' : ''}`}
            />
            <div className="min-w-0">
              <h4 className="text-base font-semibold text-foreground leading-snug break-words">{rfqItem.productName}</h4>
              <p className="text-sm text-muted-foreground mt-0.5">
                {tProcurement('requested')}: <span className="font-medium text-foreground">{rfqItem.quantity}</span>
              </p>
            </div>
          </button>
          {/* Badge on larger screens */}
          <div className="hidden sm:block">
            <StatusBadge
              variant={isComplete ? 'success' : 'muted'}
              label={isComplete ? tq('complete') : tq('incomplete')}
              dot
            />
          </div>
        </div>
        {/* Badge on small screens - new row, right aligned */}
        <div className="flex justify-end mt-2 sm:hidden">
          <StatusBadge
            variant={isComplete ? 'success' : 'muted'}
            label={isComplete ? tq('complete') : tq('incomplete')}
            dot
          />
        </div>
      </div>

      {/* Card body */}
      {!collapsed && (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FormInput
              label={tq('unitPrice')}
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={data.unitPrice}
              onChange={(e) => onUpdate(index, { unitPrice: e.target.value })}
              error={unitPriceError}
              disabled={viewMode}
            />
            <FormInput
              label={tq('discount')}
              type="number"
              min="0"
              max="100"
              step="0.01"
              placeholder="0"
              value={data.discountPercent}
              onChange={(e) => onUpdate(index, { discountPercent: e.target.value })}
              error={discountError}
              disabled={viewMode}
            />
            <FormInput
              label={tq('promoQuantity')}
              type="number"
              min="0"
              placeholder="0"
              value={data.promoQuantity}
              onChange={(e) => onUpdate(index, { promoQuantity: e.target.value })}
              disabled={viewMode}
            />
            <FormInput
              label={tq('freeUnits')}
              type="number"
              min="0"
              placeholder="0"
              value={data.freeUnits}
              onChange={(e) => onUpdate(index, { freeUnits: e.target.value })}
              disabled={viewMode}
            />
          </div>

          <div className="w-full">
            <DatePicker
              label={`${tq('expiryDate')} *`}
              value={data.expiryDate}
              onChange={(v) => onUpdate(index, { expiryDate: v })}
              min={todayDateString()}
              error={expiryError}
              disabled={viewMode}
            />
          </div>
        </div>
      )}

      {/* Live summary */}
      {isComplete && pricing && (
        <div className="border-t border-border px-4 sm:px-5 py-3 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-sm text-muted-foreground">
            {tqCommon('deliverUnits', { units: orderedQty + pricing.totalFreeUnits })}
            {pricing.totalFreeUnits > 0 && (
              <span>{' \u00b7 '}{tqCommon('freeCount', { count: pricing.totalFreeUnits })}</span>
            )}
          </div>
          <div className="flex flex-col sm:items-end gap-1 text-sm">
            <div className="text-muted-foreground">
              {tq('netTotal')}:{' '}
              <span className="font-mono font-medium text-foreground">
                {formatCurrency(net, currency)}
              </span>
            </div>
            <div className="text-muted-foreground">
              {tq('afterDiscountPromo')}:{' '}
              <span className="font-mono font-semibold text-foreground">
                {formatCurrency(pricing.effectiveTotal, currency)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

/**
 * Single-step quick quote for URGENT orders: per product line, unit price and
 * expiry date are required, discount/promo/free-units are optional. No
 * availability, MOQ, or delivery-date fields — the backend rejects
 * partial/unavailable responses outright.
 */
export function UrgentQuotationSheet({ rfq, onClose = () => {}, viewMode, reviseFrom }: UrgentQuotationSheetProps) {
  const t = useTranslations('urgent');
  const tProcurement = useTranslations('procurement');
  const router = useRouter();
  const { preferredCurrency } = useCurrencyContext();
  const createAndSend = useCreateAndSend();
  const reviseAndSend = useReviseAndSend();

  const sourceId = reviseFrom?.id ?? rfq.myQuotation?.id;
  const isRevise = !!sourceId && !viewMode;

  // Use the pharmacy's currency from the RFQ organization, fallback to supplier's preferred currency
  const displayCurrency = rfq.organization?.currency || preferredCurrency;

  const { data: itemsData, isLoading: itemsLoading } = useRfqItems(rfq.id, { limit: 100 });
  const { data: quotationData, isLoading: quotationLoading } = useQuotation(sourceId);
  const rfqItems = useMemo(() => rfq.items || itemsData?.data || [], [rfq.items, itemsData?.data]);

  const isLoading = itemsLoading || quotationLoading;

  const isLimitReached = !!rfq.myQuotation && rfq.myQuotation.version >= (rfq.maxRevisions ?? 2);
  const isReadOnly = isLimitReached;

  if (isLoading) {
    return (
      <FormSheet
        title={viewMode ? tProcurement('viewMyQuotation') : isRevise ? t('reviseQuotation') : t('responseTitle')}
        onClose={onClose}
        onSubmit={onClose}
        isSubmitting={false}
        submitLabel={isReadOnly ? t('close') : t('sendQuote')}
        cancelLabel={isReadOnly ? t('close') : undefined}
        width="w-[560px]"
        contentClassName="px-6 pt-6 pb-0"
      >
        <div className="flex justify-center p-8">
          <LoadingSpinner size="lg" />
        </div>
      </FormSheet>
    );
  }

  return (
    <UrgentQuotationSheetForm
      rfq={rfq}
      rfqItems={rfqItems}
      quotationData={quotationData}
      isRevise={isRevise}
      isReadOnly={isReadOnly}
      onClose={onClose}
      viewMode={viewMode}
      reviseFrom={reviseFrom}
      displayCurrency={displayCurrency}
      router={router}
      createAndSend={createAndSend}
      reviseAndSend={reviseAndSend}
      t={t}
      tProcurement={tProcurement}
    />
  );
}

function UrgentQuotationSheetForm({
  rfq,
  rfqItems,
  quotationData,
  isRevise,
  isReadOnly,
  onClose,
  viewMode,
  reviseFrom,
  displayCurrency,
  router,
  createAndSend,
  reviseAndSend,
  t,
  tProcurement,
}: {
  rfq: Rfq;
  rfqItems: RfqItem[];
  quotationData: Quotation | undefined;
  isRevise: boolean;
  isReadOnly: boolean;
  onClose: () => void;
  viewMode?: boolean;
  reviseFrom?: { id: string; version: number };
  displayCurrency: string;
  router: ReturnType<typeof useRouter>;
  createAndSend: ReturnType<typeof useCreateAndSend>;
  reviseAndSend: ReturnType<typeof useReviseAndSend>;
  t: ReturnType<typeof useTranslations>;
  tProcurement: ReturnType<typeof useTranslations>;
}) {
  const [items, setItems] = useState<ItemFormState[]>(() => initializeItems(rfqItems, quotationData));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const updateItem = useCallback((index: number, patch: Partial<ItemFormState>) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
    // Clear stale errors for patched fields so fixed expiry/price updates immediately (BUG-024)
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) {
        delete next[`items.${index}.${key}`];
      }
      return next;
    });
  }, []);

  const handleSubmit = () => {
    const parsed = urgentQuotationSchema.safeParse({
      items: rfqItems.map((rfqItem, i) => {
        const d = items[i] ?? EMPTY_ITEM;
        return {
          rfqItemId: rfqItem.id,
          unitPrice: parseFloat(d.unitPrice),
          expiryDate: d.expiryDate,
          discountPercent:
            d.discountPercent === '' ? '' : parseFloat(d.discountPercent),
          promoQuantity:
            d.promoQuantity === '' ? '' : parseInt(d.promoQuantity, 10),
          freeUnits: d.freeUnits === '' ? '' : parseInt(d.freeUnits, 10),
        };
      }),
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        fieldErrors[issue.path.join('.')] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    if (isRevise && reviseFrom) {
      reviseAndSend.mutate(
        {
          existingId: reviseFrom.id,
          data: {
            rfqId: rfq.id,
            items: parsed.data.items.map((item) => ({
              rfqItemId: item.rfqItemId,
              unitPrice: item.unitPrice,
              expiryDate: item.expiryDate,
              ...(item.discountPercent != null && { discountPercent: item.discountPercent }),
              ...(item.promoQuantity != null && { promoQuantity: item.promoQuantity }),
              ...(item.freeUnits != null && { freeQuantity: item.freeUnits, freeUnits: item.freeUnits }),
            })),
          },
        },
        {
          onSuccess: (result) => router.push(ROUTES.QUOTATION_DETAIL(result.id)),
        },
      );
    } else {
      createAndSend.mutate(
        {
          rfqId: rfq.id,
          items: parsed.data.items.map((item) => ({
            rfqItemId: item.rfqItemId,
            unitPrice: item.unitPrice,
            expiryDate: item.expiryDate,
            ...(item.discountPercent != null && { discountPercent: item.discountPercent }),
            ...(item.promoQuantity != null && { promoQuantity: item.promoQuantity }),
            ...(item.freeUnits != null && { freeQuantity: item.freeUnits, freeUnits: item.freeUnits }),
          })),
        },
        {
          onSuccess: (result) => router.push(ROUTES.QUOTATION_DETAIL(result.id)),
        },
      );
    }
  };

  const overallTotals = useMemo(() => rfqItems.reduce((acc, rfqItem, index) => {
    const data = items[index];
    if (!data || !data.unitPrice || parseFloat(data.unitPrice) <= 0 || !data.expiryDate) return acc;
    const price = parseFloat(data.unitPrice);
    const orderedQty = rfqItem.quantity;
    const discount = data.discountPercent ? parseFloat(data.discountPercent) : 0;
    const buyQty = data.promoQuantity ? parseInt(data.promoQuantity, 10) : 0;
    const freeQty = data.freeUnits ? parseInt(data.freeUnits, 10) : 0;

    const pricing = calculateEffectivePricing({
        unitPrice: price,
        discountPercent: discount,
        promoQuantity: buyQty,
        freeUnits: freeQty,
        orderedQty,
    });

    return {
      net: acc.net + (price * orderedQty),
      effective: acc.effective + pricing.effectiveTotal
    };
  }, { net: 0, effective: 0 }), [rfqItems, items]);

  const isSubmitting = createAndSend.isPending || reviseAndSend.isPending;

  return (
    <FormSheet
      title={viewMode ? tProcurement('viewMyQuotation') : isRevise ? t('reviseQuotation') : t('responseTitle')}
      onClose={onClose}
      onSubmit={isReadOnly ? onClose : handleSubmit}
      isSubmitting={isSubmitting}
      submitLabel={isReadOnly ? t('close') : (rfq.myQuotation ? t('updateQuote') : t('sendQuote'))}
      cancelLabel={isReadOnly ? t('close') : undefined}
      width="w-[560px]"
      contentClassName="px-6 pt-6 pb-6 space-y-6 flex flex-col"
    >
      <InlineNotice
        variant="destructive"
        className="-mx-6 -mt-6 mb-4 border-destructive/30 px-6 py-4"
      >
        <p className="text-sm font-medium text-foreground">
          {t('urgentNotice')}
        </p>
        {rfq.myQuotation && (
          <p className="text-xs text-muted-foreground mt-1">
            {t('versionInfo', { version: rfq.myQuotation.version, maxRevisions: rfq.maxRevisions ?? 2 })}
            {isReadOnly && (
              <span className="ml-2 text-destructive font-medium">
                {t('revisionLimitReached')}
              </span>
            )}
          </p>
        )}
      </InlineNotice>

      {!viewMode && displayCurrency && (
        <InlineNotice variant="info" className="-mx-6 px-6 py-3">
          <p className="text-sm text-foreground">
            <span className="font-medium">Currency:</span> Please enter all prices in <strong>{displayCurrency}</strong>
          </p>
        </InlineNotice>
      )}

      <div className="flex flex-col space-y-4">
        {rfqItems.map((rfqItem, index) => (
          <UrgentItemCard
            key={rfqItem.id}
            rfqItem={rfqItem}
            index={index}
            data={items[index] ?? EMPTY_ITEM}
            unitPriceError={errors[`items.${index}.unitPrice`]}
            discountError={errors[`items.${index}.discountPercent`]}
            expiryError={errors[`items.${index}.expiryDate`]}
            onUpdate={updateItem}
            currency={displayCurrency}
            tq={t}
            tProcurement={tProcurement}
            viewMode={isReadOnly}
          />
        ))}
      </div>

      {rfqItems.length > 0 && overallTotals.effective > 0 && (
        <div className="bg-card border-t border-border -mx-6 mt-auto">
          <div className="flex justify-between items-center px-4 sm:px-6 py-2 sm:py-3">
            <span className="font-semibold text-foreground text-xs sm:text-sm">{t('netTotal')}</span>
            <span className="font-mono font-medium text-foreground text-xs sm:text-sm">
              {formatCurrency(overallTotals.net, displayCurrency)}
            </span>
          </div>
          <div className="flex justify-between items-center px-4 sm:px-6 py-2 sm:py-3 bg-primary/5">
            <span className="font-semibold text-primary text-sm sm:text-base">{t('overallTotal')}</span>
            <div className="text-right">
              <div className="text-[10px] sm:text-xs text-primary/70 mb-0.5">{t('afterDiscountPromo')}</div>
              <span className="font-mono font-bold text-primary text-sm sm:text-base">
                {formatCurrency(overallTotals.effective, displayCurrency)}
              </span>
            </div>
          </div>
        </div>
      )}
    </FormSheet>
  );
}
