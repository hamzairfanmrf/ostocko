import type { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import type { RfqItem, SupplierInvitation } from '@/types/rfq';

export const rfqItemColumns: ColumnDef<RfqItem>[] = [
  {
    accessorKey: 'productName',
    header: ({ table }) => table.options.meta?.t?.('product') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm font-medium text-foreground">{row.original.productName}</span>
    ),
    filterFn: 'includesString',
  },
  {
    accessorKey: 'quantity',
    header: ({ table }) => table.options.meta?.t?.('qty') as React.ReactNode,
    cell: ({ row }) => <span className="text-foreground">{row.original.quantity}</span>,
  },
  {
    accessorKey: 'specifications',
    header: ({ table }) => table.options.meta?.t?.('specifications') as React.ReactNode,
    enableSorting: false,
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.specifications || '\u2014'}</span>
    ),
  },
  {
    accessorKey: 'notes',
    header: ({ table }) => table.options.meta?.t?.('notes') as React.ReactNode,
    enableSorting: false,
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.notes || '\u2014'}</span>
    ),
  },
];

export const rfqSupplierColumns: ColumnDef<SupplierInvitation>[] = [
  {
    id: 'organizationName',
    accessorKey: 'supplierOrg.name',
    header: ({ table }) => table.options.meta?.t?.('supplierName') as React.ReactNode,
    cell: ({ row, table }) => (
      <OrgIdentityPopover
        orgId={row.original.supplierOrg?.id}
        name={row.original.supplierOrg?.name}
      >
        <span className="text-sm font-medium text-foreground">
          {row.original.supplierOrg?.name ?? table.options.meta?.t?.('unknownSupplier')}
        </span>
      </OrgIdentityPopover>
    ),
    filterFn: 'includesString',
  },
  {
    accessorKey: 'supplierOrg.email',
    header: 'Email',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.supplierOrg?.email ?? ''}</span>
    ),
  },
  {
    accessorKey: 'status',
    header: ({ table }) => table.options.meta?.t?.('status') as React.ReactNode,
    cell: ({ row }) => {
      const s = row.original.status;
      return (
        <StatusBadge
          variant={
            s === 'SUBMITTED' ? 'success'
            : s === 'DECLINED' ? 'destructive'
            : s === 'VIEWED' || s === 'STARTED' ? 'info'
            : 'muted'
          }
          label={s}
          dot
        />
      );
    },
  },
];

interface ExternalSupplierInvitation {
  id: string;
  status: string;
  externalSupplier: {
    id: string;
    name: string;
    email: string | null;
    contactPerson: string | null;
  };
  _count?: {
    catalogMappingItems: number;
  };
}

export const rfqExternalSupplierColumns: ColumnDef<ExternalSupplierInvitation>[] = [
  {
    id: 'externalSupplierName',
    accessorKey: 'externalSupplier.name',
    header: ({ table }) => table.options.meta?.t?.('supplierName') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm font-medium text-foreground">
        {row.original.externalSupplier.name}
      </span>
    ),
    filterFn: 'includesString',
  },
  {
    accessorKey: 'externalSupplier.email',
    header: 'Email',
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {row.original.externalSupplier.email ?? '\u2014'}
      </span>
    ),
  },
  {
    accessorKey: 'externalSupplier.contactPerson',
    header: 'Contact Person',
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {row.original.externalSupplier.contactPerson ?? '\u2014'}
      </span>
    ),
  },
  {
    accessorKey: '_count.catalogMappingItems',
    header: 'Mapped Items',
    cell: ({ row }) => (
      <span className="text-foreground">
        {row.original._count?.catalogMappingItems ?? 0}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: ({ table }) => table.options.meta?.t?.('status') as React.ReactNode,
    cell: ({ row }) => {
      const s = row.original.status;
      return (
        <StatusBadge
          variant={
            s === 'SUBMITTED' ? 'success'
            : s === 'DECLINED' ? 'destructive'
            : s === 'VIEWED' || s === 'STARTED' ? 'info'
            : 'muted'
          }
          label={s}
          dot
        />
      );
    },
  },
];
