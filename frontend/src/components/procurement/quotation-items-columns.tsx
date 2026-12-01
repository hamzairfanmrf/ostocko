import type { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { AcceptQtyWidget } from './AcceptQtyWidget';
import { calculateEffectivePricing } from '@/lib/pricing';
import { CurrencyValue } from '@/components/shared/CurrencyValue';
import {
  AWARD_OUTCOME_LABELS,
  AWARD_OUTCOME_VARIANTS,
  type QuotationItem,
  type RfqItem,
  type AwardAllocation,
} from '@/types/rfq';

export const columns: ColumnDef<QuotationItem>[] = [
  {
    accessorKey: 'rfqItemId',
    header: ({ table }) => table.options.meta?.t?.('product') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      return (
        <div>
           <span className="font-medium text-foreground">{rfqItem?.productName ?? (table.options.meta?.t?.('unknownProduct') as string)}</span>
          {rfqItem?.specifications && (
            <p className="text-xs text-muted-foreground mt-0.5">{rfqItem.specifications}</p>
          )}
        </div>
      );
    },
  },
  {
    id: 'quantity',
    header: ({ table }) => table.options.meta?.t?.('requested') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      return (
        <span className="text-foreground">
          {rfqItem?.quantity ?? '\u2014'}
        </span>
      );
    },
  },
  {
    accessorKey: 'unitPrice',
    header: ({ table }) => table.options.meta?.t?.('unitPrice') as React.ReactNode,
    cell: ({ row }) => (
      <CurrencyValue value={row.original.unitPrice} originalCurrency={row.original.currency} currencyClassName="text-[0.75em]" />
    ),
  },
  {
    id: 'discount',
    header: ({ table }) => table.options.meta?.t?.('discount') as React.ReactNode,
    cell: ({ row, table }) => {
      const item = row.original;
      return item.discountPercent ? (
        <span className="text-success">
          {table.options.meta?.t?.('discountOff', { percent: item.discountPercent }) as React.ReactNode}
        </span>
      ) : (
        <span className="text-muted-foreground">{'\u2014'}</span>
      );
    },
  },
  {
    accessorKey: 'availability',
    header: ({ table }) => table.options.meta?.t?.('availability') as React.ReactNode,
    cell: ({ row, table }) => {
      const item = row.original;
      const avail = item.availability;
      const t = table.options.meta?.t;
      const label =
        avail === 'PARTIAL' && item.availableQuantity != null
          ? (t?.('availabilityPartialQty', { qty: item.availableQuantity }) as string)
          : avail === 'FULL'
            ? (t?.('availabilityFull') as string)
            : avail === 'PARTIAL'
              ? (t?.('availabilityPartial') as string)
              : (t?.('availabilityUnavailable') as string) ?? '\u2014';
      return (
        <StatusBadge
          variant={
            avail === 'FULL'
              ? 'success'
              : avail === 'PARTIAL'
                ? 'warning'
                : 'destructive'
          }
          label={label}
          dot
        />
      );
    },
  },
  {
    id: 'effUnitPrice',
    header: ({ table }) => table.options.meta?.t?.('effPrice') as React.ReactNode,
    cell: ({ row }) => {
      const item = row.original;
      const eff = item.discountPercent
        ? item.unitPrice * (1 - item.discountPercent / 100)
        : item.unitPrice;
      return (
        <CurrencyValue value={eff} originalCurrency={item.currency} currencyClassName="text-[0.75em]" />
      );
    },
  },
  {
    id: 'promo',
    header: ({ table }) => table.options.meta?.t?.('freeUnits') as React.ReactNode,
    cell: ({ row, table }) => {
      const item = row.original;
      if (!item.promoQuantity || !item.freeUnits) {
        return <span className="text-muted-foreground">{'\u2014'}</span>;
      }
      return (
        <span className="text-[11px] text-muted-foreground leading-tight">
          {table.options.meta?.t?.('promoFormat', {
            promoQty: item.promoQuantity,
            free: item.freeUnits,
          })}
        </span>
      );
    },
  },
  {
    id: 'moq',
    header: ({ table }) => table.options.meta?.t?.('moq') as React.ReactNode,
    cell: ({ row }) => {
      const item = row.original;
      return item.moq ? (
        <span className="text-foreground">{item.moq}</span>
      ) : (
        <span className="text-muted-foreground">{'\u2014'}</span>
      );
    },
  },
  {
    id: 'net',
    header: ({ table }) => table.options.meta?.t?.('net') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      if (!rfqItem) return <span className="text-muted-foreground font-mono">{'\u2014'}</span>;
      return (
        <CurrencyValue value={row.original.unitPrice * rfqItem.quantity} originalCurrency={row.original.currency} currencyClassName="text-[0.75em]" />
      );
    },
  },
  {
    id: 'total',
    header: ({ table }) => table.options.meta?.t?.('total') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      if (!rfqItem) return <span className="text-muted-foreground font-mono">{'\u2014'}</span>;
      const item = row.original;
      const pricing = calculateEffectivePricing({
        unitPrice: item.unitPrice,
        discountPercent: item.discountPercent ?? 0,
        promoQuantity: item.promoQuantity ?? 0,
        freeUnits: item.freeUnits ?? 0,
        orderedQty: rfqItem.quantity,
      });
      return (
        <CurrencyValue value={pricing.effectiveTotal} originalCurrency={item.currency} currencyClassName="text-[0.75em]" />
      );
    },
  },
  {
    id: 'acceptQty',
    header: ({ table }) => (
      <div className="flex flex-col items-center gap-0">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {(table.options.meta?.t?.('award') as string)}
        </span>
      </div>
    ),
    cell: ({ row, table }) => {
      const meta = table.options.meta as Record<string, unknown> | undefined;
      const rfqItemMap = meta?.rfqItemMap as Map<string, RfqItem> | undefined;
      const acceptMap = meta?.acceptMap as Map<string, AwardAllocation> | undefined;
      const onAcceptChange = meta?.onAcceptChange as ((id: string, value: string) => void) | undefined;
      const satisfiedRfqItemIds = meta?.satisfiedRfqItemIds as Set<string> | undefined;

      const item = row.original;
      const existing = acceptMap?.get(item.id);
      const rfqItem = rfqItemMap?.get(item.rfqItemId);

      const awardedQty = existing?.awardedQuantity ?? 0;
      const orderedQty = rfqItem?.quantity ?? 0;
      const remainingQty = Math.max(0, orderedQty - awardedQty);
      const effectiveUnitCost = item.unitPrice && rfqItem
        ? calculateEffectivePricing({
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent ?? 0,
            promoQuantity: item.promoQuantity ?? 0,
            freeUnits: item.freeUnits ?? 0,
            orderedQty: rfqItem.quantity,
          }).effectiveUnitCost
        : 0;

      // Fully awarded via satisfiedRfqItemIds (another quotation covered it all)
      if (rfqItem && satisfiedRfqItemIds?.has(item.rfqItemId) && !existing) {
        return (
          <StatusBadge
            variant="success"
            label={(table.options.meta?.t?.('fullyAwarded') as string)}
            dot
          />
        );
      }

      return (
        <div className="flex flex-col gap-1.5 min-w-[140px]">
          {/* Already-awarded info */}
          {existing && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <StatusBadge
                variant={AWARD_OUTCOME_VARIANTS[existing.outcomeStatus as keyof typeof AWARD_OUTCOME_VARIANTS] ?? 'muted'}
                label={AWARD_OUTCOME_LABELS[existing.outcomeStatus as keyof typeof AWARD_OUTCOME_LABELS] ?? existing.outcomeStatus}
                dot
              />
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {table.options.meta?.t?.('unitsCount', { awarded: existing.awardedQuantity, ordered: orderedQty })}
              </span>
            </div>
          )}
          {/* Widget for remaining qty — only if still some left to award */}
          {remainingQty > 0 ? (
            <div className="flex flex-col gap-0.5">
              {existing && (
                <span className="text-[10px] text-muted-foreground">
                  {table.options.meta?.t?.('remaining', { qty: remainingQty })}
                </span>
              )}
              <AcceptQtyWidget
                itemId={item.id}
                max={remainingQty}
                effectiveUnitCost={effectiveUnitCost}
                currency={item.currency ?? ''}
                onCommit={(id, val) => onAcceptChange?.(id, val)}
              />
            </div>
          ) : existing ? (
            <span className="text-[10px] text-success font-medium italic">{table.options.meta?.t?.('fullyAwarded')}</span>
          ) : null}
        </div>
      );
    },
  },
];
