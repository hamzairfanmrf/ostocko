import { type ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { ROUTES } from '@/constants/routes';
import type { AdminSubscription } from '@/hooks/useBilling';
import { minorUnitsToMajor } from '@/hooks/useBilling';
import { formatDate } from '@/lib/date';

export const columns: ColumnDef<AdminSubscription>[] = [
  {
    accessorKey: 'organization',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('organizationColumn') as React.ReactNode,
    cell: ({ row }) => (
      <div>
        <OrgIdentityPopover
          orgId={row.original.organization.id}
          name={row.original.organization.name}
          href={ROUTES.ADMIN_ORGANIZATION_DETAIL(row.original.organization.id)}
        >
          <span className="text-sm font-medium text-foreground">
            {row.original.organization.name}
          </span>
        </OrgIdentityPopover>
        <p className="text-xs text-muted-foreground capitalize">
          {row.original.organization.type.toLowerCase()}
        </p>
      </div>
    ),
  },
  {
    accessorKey: 'plan',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('planColumn') as React.ReactNode,
    cell: ({ row }) => (
      <div className="flex flex-col items-start">
        <Badge variant="secondary" className="font-normal">
          {row.original.plan.name}
        </Badge>
        {row.original.plan.label && (
          <span className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wide ${
            row.original.plan.label === 'PRO'
              ? 'bg-primary/10 text-primary'
              : row.original.plan.label === 'ENTERPRISE'
                ? 'bg-amber-500/10 text-amber-600'
                : 'bg-muted text-muted-foreground'
          }`}>
            {row.original.plan.label}
          </span>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'amount',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('amountColumn') as React.ReactNode,
    cell: ({ row }) => {
      const amount = minorUnitsToMajor(row.original.amount);
      const interval = row.original.billingInterval;
      const count = row.original.billingIntervalCount;
      const period = count > 1 ? `${count} ${interval}s` : interval;
      return (
        <div>
          <span className="text-sm font-medium text-foreground">
            {row.original.currency} {amount}
          </span>
          <p className="text-xs text-muted-foreground">per {period}</p>
        </div>
      );
    },
  },
  {
    accessorKey: 'status',
    header: ({ table }) => table.options.meta?.tCommon?.('status') as React.ReactNode,
    cell: ({ row }) => {
      const status = row.original.status;
      const variant =
        status === 'ACTIVE'
          ? 'success'
          : status === 'TRIALING'
            ? 'info'
            : status === 'PAST_DUE'
              ? 'warning'
              : 'destructive';
      return (
        <StatusBadge
          variant={variant}
          label={status.toLowerCase().replace('_', ' ')}
          dot
        />
      );
    },
  },
  {
    accessorKey: 'currentPeriodEnd',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('periodEndColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.currentPeriodEnd
          ? formatDate(row.original.currentPeriodEnd)
          : '-'}
      </span>
    ),
  },
  {
    accessorKey: 'nextBilledAt',
    header: ({ table }) => table.options.meta?.t?.('nextBillingColumn') as React.ReactNode,
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.nextBilledAt
          ? formatDate(row.original.nextBilledAt)
          : '-'}
      </span>
    ),
  },
  {
    accessorKey: 'provider',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('providerColumn') as React.ReactNode,
    cell: ({ row, table }) =>
      row.original.provider ? (
        <span className="text-sm text-muted-foreground capitalize">
          {row.original.provider.name}
        </span>
      ) : (
        <Badge variant="secondary" className="font-normal">
          {table.options.meta?.t?.('sourceManual') ?? 'Manual'}
        </Badge>
      ),
  },
];
