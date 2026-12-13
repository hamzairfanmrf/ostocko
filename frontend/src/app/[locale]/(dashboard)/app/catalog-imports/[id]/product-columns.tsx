'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { CatalogProduct } from '@/hooks/useCatalogImports';
import { formatCurrency } from '@/lib/utils';

export const productColumns: ColumnDef<CatalogProduct>[] = [
  {
    accessorKey: 'productName',
    header: ({ table }) => (table.options.meta as { t?: (key: string) => string })?.t?.('columnProductName') ?? 'Product Name',
    cell: ({ row }) => (
      <span className="text-sm font-medium text-foreground">{row.original.productName}</span>
    ),
  },
  {
    accessorKey: 'unitPrice',
    header: ({ table }) => (table.options.meta as { t?: (key: string) => string })?.t?.('columnUnitPrice') ?? 'Unit Price',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.unitPrice != null ? formatCurrency(Number(row.original.unitPrice), row.original.currency) : '\u2014'}</span>
    ),
  },
  {
    accessorKey: 'ugPercent',
    header: ({ table }) => (table.options.meta as { t?: (key: string) => string })?.t?.('columnUg') ?? 'UG',
    cell: ({ row }) => {
      const { ugPercent, discountPercent } = row.original;
      if (ugPercent == null && discountPercent == null) return <span className="text-muted-foreground">{'\u2014'}</span>;
      return (
        <span className="whitespace-nowrap">
          {ugPercent != null && <span className="font-medium text-foreground">{Number(ugPercent)}%</span>}
          {discountPercent != null && Number(discountPercent) > 0 && (
            <span className="text-xs text-muted-foreground"> {ugPercent != null ? '· ' : ''}−{Number(discountPercent)}%</span>
          )}
        </span>
      );
    },
  },
  {
    accessorKey: 'expiryDate',
    header: ({ table }) => (table.options.meta as { t?: (key: string) => string })?.t?.('columnExpiry') ?? 'Expiry',
    cell: ({ row }) => {
      const d = row.original.expiryDate;
      // Listings give month and year only.
      return <span className="text-muted-foreground whitespace-nowrap">{d ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : '\u2014'}</span>;
    },
  },
  {
    accessorKey: 'manufacturer',
    header: ({ table }) => (table.options.meta as { t?: (key: string) => string })?.t?.('columnManufacturer') ?? 'Manufacturer',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.manufacturer || '\u2014'}</span>
    ),
  },
  {
    accessorKey: 'quantity',
    header: ({ table }) => (table.options.meta as { t?: (key: string) => string })?.t?.('columnQuantity') ?? 'Qty',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.quantity ?? '\u2014'}</span>
    ),
  },
];
