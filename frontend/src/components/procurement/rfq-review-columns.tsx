import type { ColumnDef } from '@tanstack/react-table';
import type { CreateRfqItemInput } from '@/types/rfq';
import type { Supplier } from '@/hooks/useSuppliers';
import { AppImage } from '@/components/shared/AppImage';
import { DEFAULT_IMAGE } from '@/constants/assets';

export function getRfqItemColumns(t: (key: string) => string): ColumnDef<CreateRfqItemInput>[] {
  return [
    {
      accessorKey: 'productName',
      header: t('productName'),
      cell: ({ row }) => {
        const img = row.original.productImageUrl ?? null;
        return (
          <div className="flex items-center gap-2">
            <AppImage
              src={img}
              alt={row.original.productName}
              fallback={DEFAULT_IMAGE}
              width={32}
              height={32}
              className="w-8 h-8 rounded border border-border"
              imageClassName="object-cover"
              preview={!!img}
            />
            <span className="text-sm font-medium text-foreground">{row.original.productName}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'quantity',
      header: t('qty'),
      cell: ({ row }) => <span className="text-foreground">{row.original.quantity}</span>,
    },
    {
      accessorKey: 'specifications',
      header: t('specifications'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.specifications || '\u2014'}</span>
      ),
    },
    {
      accessorKey: 'notes',
      header: t('notes'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.notes || '\u2014'}</span>
      ),
    },
  ];
}

export function getRfqSupplierColumns(t: (key: string) => string): ColumnDef<Supplier>[] {
  return [
    {
      accessorKey: 'name',
      header: t('supplierName'),
      cell: ({ row }) => (
        <span className="text-sm font-medium text-foreground">{row.original.name}</span>
      ),
    },
    {
      accessorKey: 'email',
      header: t('email'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.email}</span>
      ),
    },
    {
      id: 'location',
      header: t('location'),
      cell: ({ row }) => {
        const s = row.original;
        return (
          <span className="text-muted-foreground">
            {[s.city, s.country].filter(Boolean).join(', ') || '\u2014'}
          </span>
        );
      },
    },
  ];
}
