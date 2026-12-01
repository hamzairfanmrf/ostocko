import { type ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { UserAvatar } from '@/components/shared/UserAvatar';
import { ROUTES } from '@/constants/routes';
import type { AdminUser } from '@/types/domain';

export const columns: ColumnDef<AdminUser>[] = [
  {
    accessorKey: 'user',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('userColumn') as React.ReactNode,
    cell: ({ row }) => (
      <div className="flex items-center gap-3 min-w-0">
        <UserAvatar
          alt={`${row.original.firstName} ${row.original.lastName}`}
          className="w-8 h-8 rounded-full object-cover flex-shrink-0"
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground truncate">
            {row.original.firstName} {row.original.lastName}
          </p>
          <p className="text-xs text-muted-foreground truncate max-w-[150px] sm:max-w-[200px]" title={row.original.email}>
            {row.original.email}
          </p>
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'organization',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('organizationColumn') as React.ReactNode,
    cell: ({ row }) => (
      <OrgIdentityPopover
        orgId={row.original.organization?.id}
        name={row.original.organization?.name}
        href={
          row.original.organization?.id
            ? ROUTES.ADMIN_ORGANIZATION_DETAIL(row.original.organization.id)
            : undefined
        }
      >
        <span className="text-xs sm:text-sm text-muted-foreground truncate max-w-[110px] sm:max-w-[180px] inline-block align-middle">
          {row.original.organization?.name ?? '-'}
        </span>
      </OrgIdentityPopover>
    ),
  },
  {
    accessorKey: 'role',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.tCommon?.('role') as React.ReactNode,
    cell: ({ row, table }) => (
      <span className="text-sm text-foreground">{table.options.meta?.tRoles?.(row.original.role?.name ?? '-')}</span>
    ),
  },
  {
    accessorKey: 'isActive',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.tCommon?.('status') as React.ReactNode,
    cell: ({ row }) => (
      <StatusBadge
        variant={row.original.isActive ? 'success' : 'destructive'}
        label={row.original.isActive ? 'active' : 'inactive'}
        dot
      />
    ),
  },
  {
    accessorKey: 'emailVerified',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('emailVerifiedColumn') as React.ReactNode,
    cell: ({ row }) => (
      <StatusBadge
        variant={row.original.emailVerified ? 'success' : 'warning'}
        label={row.original.emailVerified ? 'verified' : 'pending'}
        dot
      />
    ),
  },
  {
    accessorKey: 'lastLoginAt',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('lastSeenColumn') as React.ReactNode,
    cell: ({ row, table }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.lastLoginAt
          ? new Date(row.original.lastLoginAt).toLocaleDateString()
          : table.options.meta?.tCommon?.('never')}
      </span>
    ),
  },
];
