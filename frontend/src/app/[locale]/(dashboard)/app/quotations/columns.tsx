import type { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { VersionTag } from '@/components/shared/VersionTag';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import { formatDate } from '@/lib/date';
import type { Quotation, QuotationStatus } from '@/types/rfq';
import { QUOTATION_STATUS_LABELS, QUOTATION_STATUS_VARIANTS } from '@/types/rfq';

function getLineItemsPreview(quotation: Quotation) {
  const totalItems = quotation._count?.items ?? quotation.items?.length ?? 0;
  const firstNamedItem = quotation.items?.find((item) =>
    item.rfqItem?.productName || item.productName || item.rfqItemName || item.description
  );

  const firstLabel = firstNamedItem?.rfqItem?.productName
    ?? firstNamedItem?.productName
    ?? firstNamedItem?.rfqItemName
    ?? firstNamedItem?.description
    ?? null;

  return {
    firstLabel,
    totalItems,
    remainingItems: firstLabel ? Math.max(totalItems - 1, 0) : 0,
  };
}

export const columns: ColumnDef<Quotation>[] = [
  {
    id: 'supplier',
    enableSorting: false,
    header: ({ table }) => {
      const isPharmacy = table.options.meta?.isPharmacy;
      const t = table.options.meta?.t;
      return isPharmacy ? t?.('supplier') ?? 'Supplier' : t?.('rfq') ?? 'RFQ';
    },
    cell: ({ row, table }) => {
      const isPharmacy = table.options.meta?.isPharmacy;
      if (isPharmacy) {
        const org = row.original.organization;
        const name = org?.name ?? row.original.externalSupplier?.name ?? '—';
        return (
          <div className="flex items-center gap-2">
            <OrgAvatar name={name} logoUrl={org?.logoUrl} size={28} preview={false} />
            <OrgIdentityPopover orgId={org?.id} name={org?.name}>
              <span className="truncate text-sm font-medium text-foreground">{name}</span>
            </OrgIdentityPopover>
          </div>
        );
      }
      return (
        <span className="font-mono text-sm font-medium text-foreground">
          {row.original.rfq?.rfqNumber ?? '—'}
        </span>
      );
    },
  },
  {
    accessorKey: 'rfq.title',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('title') ?? 'Title',
    cell: ({ row }) => (
      <span className="text-foreground">{row.original.rfq?.title ?? '—'}</span>
    ),
  },
  {
    accessorKey: 'status',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('requestDetails') ?? 'Status',
    cell: ({ row }) => {
      const status = row.original.status as QuotationStatus;
      return (
        <StatusBadge
          variant={QUOTATION_STATUS_VARIANTS[status] ?? 'muted'}
          label={QUOTATION_STATUS_LABELS[status] ?? status}
          dot
        />
      );
    },
  },
  {
    accessorKey: 'version',
    header: ({ table }) => table.options.meta?.t?.('version') ?? 'Version',
    cell: ({ row }) => (
      <VersionTag version={row.original.version} compact />
    ),
  },
  {
    id: 'items',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('lineItems') ?? 'Items',
    cell: ({ row }) => {
      const { firstLabel, totalItems, remainingItems } = getLineItemsPreview(row.original);

      if (!firstLabel) {
        return (
          <span className="text-muted-foreground text-sm">
            {totalItems === 0 ? '—' : `${totalItems} items`}
          </span>
        );
      }

      return (
        <div className="flex min-w-0 items-center gap-2">
          <span className="max-w-[12rem] truncate text-sm text-foreground" title={firstLabel}>
            {firstLabel}
          </span>
          {remainingItems > 0 && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] leading-none font-medium text-muted-foreground">
              +{remainingItems}
            </span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: 'submittedAt',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('submitted') ?? 'Submitted',
    cell: ({ row }) => {
      if (!row.original.submittedAt) return <span className="text-muted-foreground">—</span>;
      return (
        <span className="text-muted-foreground text-sm">
          {formatDate(row.original.submittedAt)}
        </span>
      );
    },
  },
  {
    accessorKey: 'createdAt',
    header: ({ table }) => table.options.meta?.t?.('created') ?? 'Created',
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm">
        {formatDate(row.original.createdAt)}
      </span>
    ),
  },
];
