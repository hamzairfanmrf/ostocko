import type { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatCurrency } from '@/lib/utils';
import type { QuotationItem } from '@/types/rfq';

export const requestedItemColumns: ColumnDef<QuotationItem>[] = [
  {
    id: 'product',
    header: ({ table }) => table.options.meta?.tc?.('product') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      return (
        <span className="text-sm font-medium text-foreground">
          {rfqItem?.productName ?? row.original.rfqItemId.slice(0, 8)}
        </span>
      );
    },
  },
  {
    id: 'requested',
    header: ({ table }) => table.options.meta?.t?.('requested') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      return (
        <span className="text-foreground">
          {rfqItem ? `${rfqItem.quantity}` : '\u2014'}
        </span>
      );
    },
  },
  {
    id: 'specifications',
    header: ({ table }) => table.options.meta?.tc?.('specifications') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      return (
        <span className="text-muted-foreground max-w-[200px] truncate block">
          {rfqItem?.specifications || '\u2014'}
        </span>
      );
    },
  },
  {
    id: 'rfqNotes',
    header: ({ table }) => table.options.meta?.t?.('notes') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      return (
        <span className="text-muted-foreground max-w-[200px] truncate block">
          {rfqItem?.notes || '\u2014'}
        </span>
      );
    },
  },
];

export const quotationItemColumns: ColumnDef<QuotationItem>[] = [
  {
    id: 'product',
    header: ({ table }) => table.options.meta?.tc?.('product') as React.ReactNode,
    cell: ({ row, table }) => {
      const rfqItemMap = table.options.meta?.rfqItemMap;
      const rfqItem = rfqItemMap?.get(row.original.rfqItemId);
      return (
        <span className="text-sm font-medium text-foreground">
          {rfqItem?.productName ?? row.original.rfqItemId.slice(0, 8)}
        </span>
      );
    },
  },
  {
    accessorKey: 'unitPrice',
    header: ({ table }) => table.options.meta?.t?.('unitPrice') as React.ReactNode,
    cell: ({ row }) => (
      <span className="font-mono text-foreground">{formatCurrency(row.original.unitPrice, row.original.currency)}</span>
    ),
  },
  {
    id: 'discount',
    header: ({ table }) => table.options.meta?.t?.('discount') as React.ReactNode,
    cell: ({ row, table }) => {
      const item = row.original;
      return item.discountPercent ? (
        <span className="text-success">
          {table.options.meta?.tc?.('discountOff', { percent: item.discountPercent }) as React.ReactNode}
        </span>
      ) : (
        <span className="text-muted-foreground">{'\u2014'}</span>
      );
    },
  },
  {
    id: 'freeUnits',
    header: ({ table }) => table.options.meta?.t?.('freeUnits') as React.ReactNode,
    cell: ({ row }) => {
      const item = row.original;
      return item.freeUnits ? (
        <span className="text-foreground">+{item.freeUnits}</span>
      ) : (
        <span className="text-muted-foreground">{'\u2014'}</span>
      );
    },
  },
  {
    id: 'moq',
    header: () => <span>MOQ</span>,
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
    id: 'availability',
    header: ({ table }) => table.options.meta?.t?.('availability') as React.ReactNode,
    cell: ({ row, table }) => {
      const item = row.original;
      const tc = table.options.meta?.tc;
      return (
        <StatusBadge
          variant={
            item.availability === 'FULL' ? 'success'
            : item.availability === 'PARTIAL' ? 'warning'
            : 'destructive'
          }
          label={
            (item.availability === 'FULL'
              ? tc?.('availabilityFull')
              : item.availability === 'PARTIAL'
                ? tc?.('availabilityPartial')
                : tc?.('availabilityUnavailable')) ?? '\u2014'
          }
          dot
        />
      );
    },
  },
  {
    id: 'availableQty',
    header: ({ table }) => table.options.meta?.t?.('availableQty') as React.ReactNode,
    cell: ({ row }) => {
      const item = row.original;
      return item.availableQuantity ? (
        <span className="text-foreground">{item.availableQuantity}</span>
      ) : (
        <span className="text-muted-foreground">{'\u2014'}</span>
      );
    },
  },
  {
    id: 'expiryDate',
    header: ({ table }) => table.options.meta?.t?.('expiryDate') as React.ReactNode,
    cell: ({ row }) => {
      const item = row.original;
      return item.expiryDate ? (
        <span className="text-foreground">{new Date(item.expiryDate).toLocaleDateString()}</span>
      ) : (
        <span className="text-muted-foreground">{'\u2014'}</span>
      );
    },
  },
  {
    id: 'notes',
    header: ({ table }) => table.options.meta?.t?.('notes') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-muted-foreground max-w-[160px] truncate block">
        {row.original.notes || '\u2014'}
      </span>
    ),
  },
];
