'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { CatalogImport } from '@/hooks/useCatalogImports';
import { StatusBadge } from '@/components/shared/StatusBadge';

const STATUS_VARIANTS: Record<string, 'info' | 'warning' | 'success' | 'destructive'> = {
  PENDING: 'info',
  PROCESSING: 'warning',
  OCR_PROCESSING: 'info',
  CLASSIFYING: 'warning',
  COMPLETED: 'success',
  FAILED: 'destructive',
};

export const columns: ColumnDef<CatalogImport>[] = [
  {
    accessorKey: 'name',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('catalogName') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm font-medium text-foreground">
        {row.original.name}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: ({ table }) => table.options.meta?.t?.('status') as React.ReactNode,
    cell: ({ row }) => {
      const status = row.original.status;
      return (
        <StatusBadge
          variant={STATUS_VARIANTS[status] ?? 'info'}
          label={status}
          loading={status === 'OCR_PROCESSING' || status === 'CLASSIFYING'}
        />
      );
    },
  },
  {
    accessorKey: 'externalSupplierName',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('supplier') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {row.original.externalSupplierName || '\u2014'}
      </span>
    ),
  },
  {
    accessorKey: 'confirmedAt',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('confirmed') as React.ReactNode,
    cell: ({ row }) => (
      <StatusBadge
        variant={row.original.confirmedAt ? 'success' : 'muted'}
        label={row.original.confirmedAt ? 'Confirmed' : 'Pending'}
      />
    ),
  },
  {
    id: 'products',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('products') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original._count?.products ?? 0}</span>
    ),
  },
  {
    accessorKey: 'createdAt',
    header: ({ table }) => table.options.meta?.t?.('createdAt') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {new Date(row.original.createdAt).toLocaleDateString()}
      </span>
    ),
  },
];
