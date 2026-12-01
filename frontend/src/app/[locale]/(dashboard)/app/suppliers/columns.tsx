'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Supplier } from '@/hooks/useSuppliers';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { useRouter } from 'next/navigation';
import { ROUTES } from '@/constants/routes';

const TYPE_VARIANTS: Record<string, 'info' | 'warning'> = {
  PLATFORM: 'info',
  EXTERNAL: 'warning',
};



function SupplierNameCell({ supplier }: { supplier: Supplier }) {
  const router = useRouter();
  const content = (
    <div className="flex items-center gap-3">
      <OrgAvatar name={supplier.name} logoUrl={supplier.logoUrl} size={32} preview={false} />
      <span className="text-sm font-medium text-foreground">{supplier.name}</span>
    </div>
  );

  if (supplier.type === 'PLATFORM') {
    return (
      <OrgIdentityPopover orgId={supplier.id} name={supplier.name}>
        {content}
      </OrgIdentityPopover>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        router.push(ROUTES.SUPPLIER_DETAIL(supplier.id));
      }}
      className="text-left rounded underline underline-offset-2 decoration-border hover:decoration-foreground transition-colors"
    >
      {content}
    </button>
  );
}

export const columns: ColumnDef<Supplier>[] = [
  {
    accessorKey: 'name',
    header: ({ table }) => (table.options.meta as { t?: (k: string) => string })?.t?.('title') as React.ReactNode,
    cell: ({ row }) => <SupplierNameCell supplier={row.original} />,
  },
  {
    accessorKey: 'email',
    header: ({ table }) => (table.options.meta as { t?: (k: string) => string })?.t?.('headerEmail') ?? 'Email',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.email || '\u2014'}</span>
    ),
  },
  {
    accessorKey: 'type',
    header: ({ table }) => (table.options.meta as { t?: (k: string) => string })?.t?.('headerType') ?? 'Type',
    enableSorting: false,
    cell: ({ row, table }) => {
      const type = row.original.type || 'PLATFORM';
      const t = (table.options.meta as { t?: (k: string) => string })?.t;
      const label = t ? (type === 'PLATFORM' ? t('platform') : type === 'EXTERNAL' ? t('external') : type) : type;
      return (
        <StatusBadge
          variant={TYPE_VARIANTS[type] ?? 'info'}
          label={label}
        />
      );
    },
  },
  {
    accessorKey: 'city',
    header: ({ table }) => (table.options.meta as { t?: (k: string) => string })?.t?.('headerCity') ?? 'City',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.city || '\u2014'}</span>
    ),
  },
  {
    accessorKey: 'country',
    header: ({ table }) => (table.options.meta as { t?: (k: string) => string })?.t?.('headerCountry') ?? 'Country',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.country || '\u2014'}</span>
    ),
  },
];
