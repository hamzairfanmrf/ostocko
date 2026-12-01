import type { ColumnDef } from '@tanstack/react-table';
import { Building2 } from 'lucide-react';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { OrganizationInvite } from '@/hooks/useOrgInvites';

const isExpired = (expiresAt: string) => new Date(expiresAt) < new Date();

export const columns: ColumnDef<OrganizationInvite>[] = [
  {
    accessorKey: 'email',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('emailColumn') as React.ReactNode,
    cell: ({ row }) => (
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full flex items-center justify-center text-white flex-shrink-0 bg-primary text-xs font-semibold">
          <Building2 size={14} />
        </div>
        <span className="text-sm text-foreground">
          {row.original.email}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'organizationType',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('typeColumn') as React.ReactNode,
    cell: ({ row, table }) => (
      <span className="text-sm text-foreground">
        {table.options.meta?.typeLabel?.(row.original.organizationType) as React.ReactNode}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('statusColumn') as React.ReactNode,
    cell: ({ row, table }) =>
      isExpired(row.original.expiresAt) ? (
        <StatusBadge variant="destructive" label={table.options.meta?.t?.('expired') as string} dot />
      ) : (
        <StatusBadge variant="warning" label={table.options.meta?.t?.('pending') as string} dot />
      ),
  },
  {
    accessorKey: 'createdAt',
    header: ({ table }) => table.options.meta?.t?.('sentColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {new Date(row.original.createdAt).toLocaleDateString()}
      </span>
    ),
  },
  {
    accessorKey: 'expiresAt',
    header: ({ table }) => table.options.meta?.t?.('expiresColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span
        className={`text-sm ${isExpired(row.original.expiresAt) ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {new Date(row.original.expiresAt).toLocaleDateString()}
      </span>
    ),
  },
];
