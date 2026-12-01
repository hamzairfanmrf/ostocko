import type { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { formatCurrency } from '@/lib/utils';
import {
  PURCHASE_ORDER_STATUS_LABELS,
  PURCHASE_ORDER_STATUS_VARIANTS,
  type PurchaseOrder,
  type PurchaseOrderStatus,
} from '@/types/purchase-order';

export const columns: ColumnDef<PurchaseOrder>[] = [
  {
    accessorKey: 'poNumber',
    header: ({ table }) => table.options.meta?.t?.('poNumber') ?? 'PO Number',
    cell: ({ row }) => (
      <span className="font-mono font-medium text-foreground">{row.original.poNumber}</span>
    ),
  },
  {
    id: 'rfq',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('rfq') ?? 'RFQ',
    cell: ({ row }) => (
      <div>
        <span className="font-medium text-foreground">{row.original.rfq?.rfqNumber ?? '—'}</span>
        <p className="text-xs text-muted-foreground mt-0.5 max-w-[200px] truncate">
          {row.original.rfq?.title ?? '—'}
        </p>
      </div>
    ),
  },
  {
    id: 'supplier',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('supplier') ?? 'Supplier',
    cell: ({ row }) => (
      <div>
        <OrgIdentityPopover
          orgId={row.original.supplierOrg?.id}
          name={row.original.supplierOrg?.name}
        >
          <span className="text-foreground">{row.original.supplierOrg?.name ?? row.original.externalSupplier?.name ?? '—'}</span>
        </OrgIdentityPopover>
        <p className="text-xs text-muted-foreground mt-0.5">{row.original.supplierOrg?.email ?? row.original.externalSupplier?.email ?? '—'}</p>
      </div>
    ),
  },
  {
    id: 'items',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('items') ?? 'Items',
    cell: ({ row, table }) => (
      <span className="text-muted-foreground text-sm">
        {row.original.items.length === 1
          ? (table.options.meta?.t?.('itemCount', { count: row.original.items.length }) ?? `${row.original.items.length} item`)
          : (table.options.meta?.t?.('itemCountPlural', { count: row.original.items.length }) ?? `${row.original.items.length} items`)}
      </span>
    ),
  },
  {
    id: 'totalValue',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('totalValue') ?? 'Total Value',
    cell: ({ row }) => {
      const total = row.original.items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0,
      );
      const poCurrency = row.original.items[0]?.currency;
      return (
        <span className="font-mono text-foreground">{formatCurrency(total, poCurrency)}</span>
      );
    },
  },
  {
    accessorKey: 'status',
    header: ({ table }) => table.options.meta?.t?.('status') ?? 'Status',
    cell: ({ row }) => (
      <StatusBadge
        variant={
          PURCHASE_ORDER_STATUS_VARIANTS[row.original.status as PurchaseOrderStatus] ?? 'muted'
        }
        label={
          PURCHASE_ORDER_STATUS_LABELS[row.original.status as PurchaseOrderStatus] ??
          row.original.status
        }
        dot
      />
    ),
  },
  {
    id: 'createdAt',
    header: ({ table }) => table.options.meta?.t?.('created') ?? 'Created',
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {new Date(row.original.createdAt).toLocaleDateString()}
      </span>
    ),
  },
];
