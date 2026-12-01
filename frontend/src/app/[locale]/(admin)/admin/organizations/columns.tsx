import { type ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import type { Organization } from '@/types/domain';

export const columns: ColumnDef<Organization>[] = [
  {
    accessorKey: 'name',
    header: ({ table }) => table.options.meta?.t?.('organizationColumn') as React.ReactNode,
    cell: ({ row }) => (
      <div className="flex items-center gap-3">
        <OrgAvatar name={row.original.name} logoUrl={row.original.logoUrl} size={32} />
        <div>
          <span className="text-sm font-medium text-foreground">{row.original.name}</span>
          {row.original.email && (
            <p className="text-xs text-muted-foreground">{row.original.email}</p>
          )}
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'type',
    header: ({ table }) => table.options.meta?.t?.('typeColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground capitalize">
        {row.original.type.toLowerCase()}
      </span>
    ),
  },
  {
    accessorKey: '_count',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('usersColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-foreground">{row.original._count?.members ?? 0}</span>
    ),
  },
  {
    accessorKey: 'status',
    header: ({ table }) => table.options.meta?.tCommon?.('status') as React.ReactNode,
    cell: ({ row }) => {
      const verificationSuspended = row.original.verification?.status === 'SUSPENDED';
      const effectiveStatus = verificationSuspended ? 'SUSPENDED' : row.original.status;
      return (
        <StatusBadge
          variant={
            effectiveStatus === 'ACTIVE'
              ? 'success'
              : effectiveStatus === 'PENDING_APPROVAL'
                ? 'warning'
                : 'destructive'
          }
          label={effectiveStatus.toLowerCase()}
          dot
        />
      );
    },
  },
  {
    accessorKey: 'owner',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('ownerColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.owner
          ? `${row.original.owner.firstName} ${row.original.owner.lastName}`
          : '-'}
      </span>
    ),
  },
];
