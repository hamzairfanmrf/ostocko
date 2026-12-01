import { type ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { BillingProvider } from '@/types/billing';

export const providerColumns: ColumnDef<BillingProvider>[] = [
  {
    accessorKey: 'name',
    header: ({ table }) =>
      (table.options.meta?.t?.('providerNameLabel') as React.ReactNode) ?? '',
    cell: ({ row, table }) => (
      <div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">
            {row.original.name}
          </span>
          {row.original.isDefault && (
            <span className="text-xs font-medium text-success">
              {table.options.meta?.t?.('providerDefaultBadge')}
            </span>
          )}
        </div>
        {row.original.description && (
          <p className="text-xs text-muted-foreground max-w-64 truncate">
            {row.original.description}
          </p>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'providerKey',
    header: ({ table }) =>
      (table.options.meta?.t?.('providerKeyColumn') as React.ReactNode) ?? '',
    cell: ({ row }) => (
      <span className="text-sm font-mono text-muted-foreground">
        {row.original.providerKey}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: ({ table }) =>
      (table.options.meta?.tCommon?.('status') as React.ReactNode) ?? '',
    cell: ({ row, table }) => (
      <StatusBadge
        variant={row.original.status === 'ACTIVE' ? 'success' : 'destructive'}
        label={
          (row.original.status === 'ACTIVE'
            ? table.options.meta?.t?.('activeStatus')
            : table.options.meta?.t?.('inactiveStatus')) ?? ''
        }
        dot
      />
    ),
  },
  {
    id: 'environment',
    header: ({ table }) =>
      (table.options.meta?.t?.('providerEnvironmentLabel') as React.ReactNode) ??
      '',
    cell: ({ row, table }) => {
      const isProduction = row.original.environment === 'production';
      return (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge
            variant={isProduction ? 'info' : 'warning'}
            label={
              (isProduction
                ? table.options.meta?.t?.('environmentProduction')
                : table.options.meta?.t?.('environmentSandbox')) ?? ''
            }
            dot
          />
          <span className="text-xs text-muted-foreground">
            {row.original.configured
              ? table.options.meta?.t?.('apiKeyConfigured')
              : table.options.meta?.t?.('noProviderConfiguration')}
          </span>
        </div>
      );
    },
  },
];