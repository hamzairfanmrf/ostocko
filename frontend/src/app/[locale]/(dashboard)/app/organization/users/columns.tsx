import type { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { UserAvatar } from '@/components/shared/UserAvatar';
import type { User } from '@/hooks';

export const columns: ColumnDef<User>[] = [
  {
    accessorKey: 'name',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('nameColumn') as React.ReactNode,
    cell: ({ row, table }) => (
      <div className="flex items-center gap-3">
        <UserAvatar
          alt={`${row.original.firstName} ${row.original.lastName}`}
          className="w-8 h-8 rounded-full object-cover flex-shrink-0"
        />
        <div>
          <span className="text-sm font-medium text-foreground">
            {row.original.firstName} {row.original.lastName}
            {row.original.isOwner && (
              <span className="text-info text-xs ml-1">
                ({table.options.meta?.t?.('owner') as React.ReactNode})
              </span>
            )}
          </span>
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'email',
    header: ({ table }) => table.options.meta?.t?.('emailColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.email}
      </span>
    ),
  },
  {
    accessorKey: 'role',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('roleColumn') as React.ReactNode,
    cell: ({ row, table }) => (
      <span className="text-sm text-foreground">
        {table.options.meta?.tRoles?.(row.original.role?.name ?? '-') as React.ReactNode}
      </span>
    ),
  },
  {
    accessorKey: 'isActive',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('statusColumn') as React.ReactNode,
    cell: ({ row, table }) => (
      <StatusBadge
        variant={row.original.isActive ? 'success' : 'destructive'}
        label={row.original.isActive ? table.options.meta?.t?.('active') as string : table.options.meta?.t?.('inactive') as string}
        dot
      />
    ),
  },
  {
    accessorKey: 'createdAt',
    header: ({ table }) => table.options.meta?.t?.('joinedColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {new Date(row.original.createdAt).toLocaleDateString()}
      </span>
    ),
  },
];
