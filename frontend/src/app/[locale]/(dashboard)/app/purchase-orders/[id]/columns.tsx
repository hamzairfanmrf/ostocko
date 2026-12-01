import type { ColumnDef } from '@tanstack/react-table';
import { formatCurrency } from '@/lib/utils';
import type { PurchaseOrderItem } from '@/types/purchase-order';

export const purchaseOrderItemColumns: ColumnDef<PurchaseOrderItem>[] = [
  {
    id: 'product',
    header: ({ table }) => table.options.meta?.t?.('product') ?? 'Product',
    cell: ({ row }) => (
      <div>
        <span className="font-medium text-foreground">
          {row.original.rfqItem.productName}
        </span>
        {row.original.rfqItem.specifications && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {row.original.rfqItem.specifications}
          </p>
        )}
      </div>
    ),
  },
  {
    id: 'qty',
    header: ({ table }) => table.options.meta?.t?.('qty') ?? 'Qty',
    cell: ({ row }) => (
      <span className="text-foreground font-mono">{row.original.quantity}</span>
    ),
  },
  {
    id: 'unitPrice',
    header: ({ table }) => table.options.meta?.t?.('unitPrice') ?? 'Unit Price',
    cell: ({ row }) => (
      <span className="font-mono text-foreground">
        {formatCurrency(row.original.unitPrice, row.original.currency)}
      </span>
    ),
  },
  {
    id: 'discount',
    header: ({ table }) => table.options.meta?.t?.('discount') ?? 'Discount',
    cell: ({ row, table }) => {
      const d = row.original.quotationItem?.discountPercent;
      return d ? (
        <span className="text-success text-sm">{table.options.meta?.t?.('percentOff', { d }) ?? `${d}% off`}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
  },
  {
    id: 'lineTotal',
    header: ({ table }) => table.options.meta?.t?.('lineTotal') ?? 'Line Total',
    cell: ({ row }) => {
      const discount = row.original.quotationItem?.discountPercent ?? 0;
      const effectivePrice = row.original.unitPrice * (1 - discount / 100);
      const total = effectivePrice * row.original.quantity;
      return (
        <span className="font-mono font-medium text-foreground">
          {formatCurrency(total, row.original.currency)}
        </span>
      );
    },
  },
];
