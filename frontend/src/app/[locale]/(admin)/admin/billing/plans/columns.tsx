import { type ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatCurrency } from '@/lib/utils';
import type { Plan } from '@/types/billing';

function formatBillingInterval(
  interval: string,
  count: number,
  tPricing?: (key: string, values?: Record<string, unknown>) => string,
): string {
  if (!tPricing) return count > 1 ? `every ${count} ${interval}s` : interval;
  const cap = interval.charAt(0).toUpperCase() + interval.slice(1).toLowerCase();
  if (count > 1) {
    const key = `everyCount${cap}` as const;
    try {
      return tPricing(key as string, { count });
    } catch {
      return `every ${count} ${interval}s`;
    }
  }
  const key = `perInterval${cap}` as const;
  try {
    return tPricing(key as string);
  } catch {
    return interval;
  }
}

function priceSummary(
  plan: Plan,
  t?: (key: string) => string,
  tPricing?: (key: string, values?: Record<string, unknown>) => string,
): string {
  const active = plan.prices
    .filter((price) => price.status === 'ACTIVE')
    .sort((a, b) => a.amount - b.amount);
  if (active.length === 0) {
    return t?.('planNoPrices') ?? '—';
  }
  const cheapest = active[0];
  const intervalLabel = formatBillingInterval(cheapest.billingInterval, cheapest.billingIntervalCount, tPricing);
  return `${formatCurrency(cheapest.amount / 100, cheapest.currency)} / ${intervalLabel}`;
}

function statusLabel(
  status: string,
  t?: (key: string) => string,
): string {
  if (!t) return status.toLowerCase();
  const map: Record<string, string> = {
    ACTIVE: t('activeStatus'),
    INACTIVE: t('inactiveStatus'),
    ARCHIVED: t('archivePlan'),
  };
  return map[status] ?? status.toLowerCase();
}

export const planColumns: ColumnDef<Plan>[] = [
  {
    accessorKey: 'name',
    header: ({ table }) =>
      (table.options.meta?.tCommon?.('name') as React.ReactNode) ?? '',
    cell: ({ row }) => (
      <div>
        <span className="text-sm font-medium text-foreground">
          {row.original.name}
        </span>
        {row.original.label && (
          <span className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wide ${
            row.original.label === 'PRO'
              ? 'bg-primary/10 text-primary'
              : row.original.label === 'ENTERPRISE'
                ? 'bg-amber-500/10 text-amber-600'
                : 'bg-muted text-muted-foreground'
          }`}>
            {row.original.label}
          </span>
        )}
        {row.original.description && (
          <p className="text-xs text-muted-foreground max-w-64 truncate">
            {row.original.description}
          </p>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'organizationType',
    header: ({ table }) =>
      (table.options.meta?.t?.('planOrgTypeLabel') as React.ReactNode) ?? '',
    cell: ({ row, table }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.organizationType === 'PHARMACY'
          ? table.options.meta?.t?.('pharmacyType')
          : table.options.meta?.t?.('supplierType')}
      </span>
    ),
  },
  {
    id: 'price',
    enableSorting: false,
    header: ({ table }) =>
      (table.options.meta?.t?.('priceAmountLabel') as React.ReactNode) ?? '',
    cell: ({ row, table }) => (
      <span className="text-sm text-foreground">
        {priceSummary(
          row.original,
          (table.options.meta as unknown as { t?: (k: string) => string })?.t,
          (table.options.meta as unknown as { tPricing?: (k: string, v?: Record<string, unknown>) => string })?.tPricing,
        )}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: ({ table }) =>
      (table.options.meta?.tCommon?.('status') as React.ReactNode) ?? '',
    cell: ({ row, table }) => (
      <StatusBadge
        variant={
          row.original.status === 'ACTIVE'
            ? 'success'
            : row.original.status === 'INACTIVE'
              ? 'warning'
              : 'muted'
        }
        label={statusLabel(
          row.original.status,
          (table.options.meta as unknown as { t?: (k: string) => string })?.t,
        )}
        dot
      />
    ),
  },
  {
    accessorKey: 'displayOrder',
    header: ({ table }) =>
      (table.options.meta?.t?.('planDisplayOrderLabel') as React.ReactNode) ?? '',
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.displayOrder}
      </span>
    ),
  },
];