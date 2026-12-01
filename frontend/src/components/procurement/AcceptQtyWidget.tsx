'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatCurrency } from '@/lib/utils';

/**
 * Two-column bordered widget — ACCEPT QTY | TOTAL ($).
 * The total column is computed live as acceptedQty × effectiveUnitCost,
 * so it updates in real-time as the user types a quantity.
 * Input background is transparent so it blends with the card.
 */
export function AcceptQtyWidget({
  itemId,
  max,
  initialValue = '',
  effectiveUnitCost,
  currency,
  onCommit,
}: {
  itemId: string;
  max: number;
  initialValue?: string;
  /** Effective per-unit cost after discounts/promos — used to compute the live total. */
  effectiveUnitCost: number;
  currency: string;
  onCommit: (id: string, value: string) => void;
}) {
  const t = useTranslations('quotations');
  const [localValue, setLocalValue] = useState(initialValue);

  const qty = parseInt(localValue, 10);
  const dynamicTotal =
    !isNaN(qty) && qty > 0 ? qty * effectiveUnitCost : null;

  return (
    <div className="flex items-stretch border border-border rounded-md overflow-hidden w-full sm:w-auto">
      {/* ── ACCEPT QTY column ── */}
      <div className="flex flex-col border-r border-border flex-1 sm:flex-none">
        <div className="px-3 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide bg-muted/40 border-b border-border text-center whitespace-nowrap">
          {t('acceptQty')}
        </div>
        <div className="flex-1 flex items-center justify-center px-3 py-2">
          <input
            type="number"
            min={1}
            max={max}
            value={localValue}
            placeholder="0"
            className="w-full sm:w-16 py-0 text-sm font-mono tabular-nums text-center text-foreground bg-transparent border-none outline-none focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === '') {
                setLocalValue('');
                onCommit(itemId, '');
                return;
              }
              const num = parseInt(raw, 10);
              const clamped = isNaN(num) ? 1 : Math.min(Math.max(1, num), max);
              const clamped_str = String(clamped);
              setLocalValue(clamped_str);
              onCommit(itemId, clamped_str);
            }}
          />
        </div>
      </div>

      {/* ── TOTAL ($) column ── */}
      <div className="flex flex-col flex-1 sm:flex-none">
        <div className="px-3 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide bg-muted/40 border-b border-border text-center whitespace-nowrap">
          {t('total')}
        </div>
        <div className="flex-1 flex items-center justify-center px-3 py-2">
          <span className="font-mono text-sm text-foreground tabular-nums whitespace-nowrap">
            {dynamicTotal !== null
              ? formatCurrency(dynamicTotal, currency)
              : formatCurrency(0, currency)}
          </span>
        </div>
      </div>
    </div>
  );
}
