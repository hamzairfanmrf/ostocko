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
      <span className="text-muted-foreground">{formatCurrency(Number(row.original.unitPrice), row.original.currency)}</span>
    ),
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
