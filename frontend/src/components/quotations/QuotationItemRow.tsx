  'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { BuyFreeInput } from '@/components/shared/BuyFreeInput';
import { DatePicker } from '@/components/ui/date-picker';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import type { ItemAvailability, RfqItem } from '@/types/rfq';
import { formatCurrency } from '@/lib/utils';
import { calculateEffectivePricing } from '@/lib/pricing';
import { todayDateString } from '@/lib/expiry';

export interface ItemFormData {
  rfqItemId: string;
  unitPrice: string;
  discountPercent: string;
  freeUnits: string;
  availability: ItemAvailability;
  availableQuantity: string;
  expiryDate: string;
  promoQuantity: string;
  moq: string;
  notes: string;
  currency: string;
}

export function buildInitialItems(items: RfqItem[], defaultCurrency = ''): ItemFormData[] {
  return items.map((item) => ({
    rfqItemId: item.id,
    unitPrice: '',
    discountPercent: '',
    freeUnits: '',
    availability: 'FULL',
    availableQuantity: '',
    expiryDate: '',
    promoQuantity: '',
    moq: '',
    notes: '',
    currency: defaultCurrency,
  }));
}

export interface QuotationItemRowProps {
  rfqItem: RfqItem;
  index: number;
  data: ItemFormData;
  errors: Record<string, string>;
  onChange: (field: keyof ItemFormData, value: string) => void;
  t: (key: string, params?: Record<string, string | number | Date>) => string;
  /** When set (external portal with catalog mapping), shows the supplier's catalog name
   *  as the primary identifier and the pharmacy's requested name as a secondary note. */
  catalogProductName?: string;
  /** Start the card collapsed (e.g. already-complete items in edit mode). */
  defaultCollapsed?: boolean;
}

export function QuotationItemRow({ rfqItem, index, data, errors, onChange, t, catalogProductName, defaultCollapsed = false }: QuotationItemRowProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const showQtyField = data.availability === 'PARTIAL';
  const displayName = catalogProductName ?? rfqItem.productName;
  const showRequestedAs = !!catalogProductName && catalogProductName !== rfqItem.productName;
  const isComplete = !!data.unitPrice && parseFloat(data.unitPrice) > 0;

  const price = parseFloat(data.unitPrice);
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
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('expand') : t('collapse')}
          >
            <ChevronDown
              size={18}
              className={`shrink-0 mt-1 text-muted-foreground transition-transform duration-200 ${collapsed ? '-rotate-90' : ''}`}
            />
            <div className="min-w-0">
              <h4 className="text-base font-semibold text-foreground leading-snug break-words">{displayName}</h4>
              <p className="text-sm text-muted-foreground mt-0.5">
                {t('requested')}: <span className="font-medium text-foreground">{rfqItem.quantity}</span>
              </p>
              {rfqItem.specifications && (
                <p className="text-xs text-muted-foreground mt-0.5">{t('specifications')}: {rfqItem.specifications}</p>
              )}
              {showRequestedAs && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t('requestedAs')}: <span className="font-medium">{rfqItem.productName}</span>
                </p>
              )}
            </div>
          </button>
          {/* Badge on larger screens */}
          <div className="hidden sm:block">
            <StatusBadge
              variant={isComplete ? 'success' : 'muted'}
              label={isComplete ? t('complete') : t('incomplete')}
              dot
            />
          </div>
        </div>
        {/* Badge on small screens - new row, right aligned */}
        <div className="flex justify-end mt-2 sm:hidden">
          <StatusBadge
            variant={isComplete ? 'success' : 'muted'}
            label={isComplete ? t('complete') : t('incomplete')}
            dot
          />
        </div>
      </div>

      {/* Card body */}
      {!collapsed && (
        <div className="p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <FormInput
            label={`${t('unitPrice')} *`}
            type="number"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            value={data.unitPrice}
            error={errors[`items.${index}.unitPrice`]}
            onChange={(e) => onChange('unitPrice', e.target.value)}
          />
          <FormInput
            label={t('discount')}
            type="number"
            min="0"
            max="100"
            placeholder="0"
            value={data.discountPercent}
            onChange={(e) => onChange('discountPercent', e.target.value)}
          />
          <BuyFreeInput
            className="col-span-2 lg:col-span-2"
            buyValue={data.promoQuantity}
            freeValue={data.freeUnits}
            onBuyChange={(v) => onChange('promoQuantity', v)}
            onFreeChange={(v) => onChange('freeUnits', v)}
            buyLabel={t('buy')}
            freeLabel={t('free')}
            max={rfqItem.quantity}
            buyError={errors[`items.${index}.promoQuantity`]}
            freeError={errors[`items.${index}.freeUnits`]}
          />
          <FormInput
            label={t('moq')}
            type="number"
            min="0"
            max={rfqItem.quantity}
            placeholder="0"
            value={data.moq}
            error={errors[`items.${index}.moq`]}
            onChange={(e) => onChange('moq', e.target.value)}
          />
          <div className="col-span-2 lg:col-span-1 flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground">{t('availability')} *</label>
            <Select
              value={data.availability}
              onValueChange={(val) => onChange('availability', val as ItemAvailability)}
            >
              <SelectTrigger className="w-full h-auto py-3 text-base">
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FULL">{t('full')}</SelectItem>
                <SelectItem value="PARTIAL">{t('partial')}</SelectItem>
                <SelectItem value="UNAVAILABLE">{t('unavailable')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {showQtyField && (
            <FormInput
              label={t('availableQty')}
              type="number"
              min="0"
              placeholder="0"
              value={data.availableQuantity}
              onChange={(e) => onChange('availableQuantity', e.target.value)}
            />
          )}
          <div className="col-span-2 lg:col-span-1">
            <DatePicker
              label={t('expiryDate')}
              value={data.expiryDate}
              onChange={(val) => onChange('expiryDate', val)}
              min={todayDateString()}
              error={errors[`items.${index}.expiryDate`]}
            />
          </div>
          <div className="col-span-2 lg:col-span-4">
            <FormTextarea
              label={t('notes')}
              rows={2}
              placeholder="e.g. batch-specific details, pricing notes..."
              value={data.notes}
              onChange={(e) => onChange('notes', e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Live summary */}
      {isComplete && pricing && (
        <div className="border-t border-border px-4 sm:px-5 py-3 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-sm text-muted-foreground">
            {t('deliverUnits', { units: orderedQty + pricing.totalFreeUnits })}
            {pricing.totalFreeUnits > 0 && (
              <span>{' \u00b7 '}{t('freeCount', { count: pricing.totalFreeUnits })}</span>
            )}
          </div>
          <div className="flex flex-col sm:items-end gap-1 text-sm">
            <div className="text-muted-foreground">
              {t('net')}:{' '}
              <span className="font-mono font-medium text-foreground">
                {formatCurrency(net, data.currency)}
              </span>
            </div>
            <div className="text-muted-foreground">
              {t('afterDiscountPromo')}:{' '}
              <span className="font-mono font-semibold text-foreground">
                {formatCurrency(pricing.effectiveTotal, data.currency)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}