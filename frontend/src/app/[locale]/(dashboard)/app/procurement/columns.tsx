import type { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import { formatDate } from '@/lib/date';
import type { Rfq, RfqStatus, SupplierInvitationStatus } from '@/types/rfq';
import {
  RFQ_STATUS_LABELS,
  RFQ_STATUS_VARIANTS,
  INVITATION_STATUS_LABELS,
  INVITATION_STATUS_VARIANTS,
} from '@/types/rfq';

function getRfqStatusLabel(status: RfqStatus, t?: (key: string) => string): string {
  const keyMap: Record<RfqStatus, string> = {
    DRAFT: 'rfqStatusDraft',
    SENT: 'rfqStatusSent',
    IN_REVIEW: 'rfqStatusInReview',
    FINALIZED: 'rfqStatusFinalized',
    CLOSED: 'rfqStatusClosed',
    CANCELLED: 'rfqStatusCancelled',
  };
  const key = keyMap[status];
  if (key && t) {
    const translated = t(key);
    if (translated !== key) return translated;
  }
  return RFQ_STATUS_LABELS[status] ?? status;
}

function getInvitationStatusLabel(status: SupplierInvitationStatus, t?: (key: string) => string): string {
  const keyMap: Record<SupplierInvitationStatus, string> = {
    INVITED: 'invitationStatusInvited',
    VIEWED: 'invitationStatusViewed',
    STARTED: 'invitationStatusStarted',
    SUBMITTED: 'invitationStatusSubmitted',
    DECLINED: 'invitationStatusDeclined',
    EXPIRED: 'invitationStatusExpired',
  };
  const key = keyMap[status];
  if (key && t) {
    const translated = t(key);
    if (translated !== key) return translated;
  }
  return INVITATION_STATUS_LABELS[status] ?? status;
}

export const pharmacyColumns: ColumnDef<Rfq>[] = [
  {
    accessorKey: 'rfqNumber',
    header: ({ table }) => table.options.meta?.t?.('rfqNumber') as string,
    cell: ({ row }) => (
      <span className="font-mono text-sm font-medium text-foreground">
        {row.original.rfqNumber}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('itemTitle') as string,
    cell: ({ row }) => (
      <span className="text-foreground">{row.original.title}</span>
    ),
  },
  {
    accessorKey: 'status',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('status') as string,
    cell: ({ row, table }) => {
      const status = row.original.status as RfqStatus;
      const t = (table.options.meta as { t?: (key: string) => string } | undefined)?.t;
      return (
        <StatusBadge
          variant={RFQ_STATUS_VARIANTS[status] ?? 'muted'}
          label={getRfqStatusLabel(status, t)}
          dot
        />
      );
    },
  },
  {
    accessorKey: '_count',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('items') as string,
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {row.original._count?.items ?? row.original.items?.length ?? 0}
      </span>
    ),
  },
  {
    id: 'quotations',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('quotations') as string,
    cell: ({ row }) => {
      const count = row.original._count?.quotations ?? 0;
      return (
        <span className="text-muted-foreground">{count}</span>
      );
    },
  },
  {
    accessorKey: 'deadline',
    header: ({ table }) => table.options.meta?.t?.('deadline') as string,
    cell: ({ row }) => {
      if (!row.original.deadline) return <span className="text-muted-foreground">—</span>;
      return (
        <span className="text-muted-foreground text-sm">
          {formatDate(row.original.deadline)}
        </span>
      );
    },
  },
  {
    accessorKey: 'createdAt',
    header: ({ table }) => table.options.meta?.t?.('created') as string,
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm">
        {formatDate(row.original.createdAt)}
      </span>
    ),
  },
];

export const supplierColumns: ColumnDef<Rfq>[] = [
  {
    accessorKey: 'rfqNumber',
    header: ({ table }) => table.options.meta?.t?.('rfqNumber') as string,
    cell: ({ row }) => (
      <span className="font-mono text-sm font-medium text-foreground">
        {row.original.rfqNumber}
      </span>
    ),
  },
  {
    accessorKey: 'title',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('itemTitle') as string,
    cell: ({ row }) => (
      <span className="text-foreground">{row.original.title}</span>
    ),
  },
  {
    id: 'pharmacy',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('pharmacy') as string,
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <OrgAvatar
          name={row.original.organization?.name ?? '—'}
          logoUrl={row.original.organization?.logoUrl}
          size={28}
          preview={false}
        />
        <OrgIdentityPopover
          orgId={row.original.organization?.id}
          name={row.original.organization?.name}
        >
          <span className="text-foreground">
            {row.original.organization?.name ?? '—'}
          </span>
        </OrgIdentityPopover>
      </div>
    ),
  },
  {
    accessorKey: 'status',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('status') as string,
    cell: ({ row, table }) => {
      const status = row.original.status as RfqStatus;
      const t = (table.options.meta as { t?: (key: string) => string } | undefined)?.t;
      return (
        <StatusBadge
          variant={RFQ_STATUS_VARIANTS[status] ?? 'muted'}
          label={getRfqStatusLabel(status, t)}
          dot
        />
      );
    },
  },
  {
    id: 'invitationStatus',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('response') as string,
    cell: ({ row, table }) => {
      const invitation = row.original.invitations?.[0];
      if (!invitation) return <span className="text-muted-foreground">—</span>;
      const status = invitation.status as SupplierInvitationStatus;
      const t = (table.options.meta as { t?: (key: string) => string } | undefined)?.t;
      return (
        <StatusBadge
          variant={INVITATION_STATUS_VARIANTS[status] ?? 'muted'}
          label={getInvitationStatusLabel(status, t)}
          dot
        />
      );
    },
  },
  {
    id: 'items',
    enableSorting: false,
    header: ({ table }) => table.options.meta?.t?.('items') as string,
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {row.original._count?.items ?? row.original.items?.length ?? 0}
      </span>
    ),
  },
  {
    accessorKey: 'deadline',
    header: ({ table }) => table.options.meta?.t?.('deadline') as string,
    cell: ({ row }) => {
      if (!row.original.deadline) return <span className="text-muted-foreground">—</span>;
      return (
        <span className="text-muted-foreground text-sm">
          {formatDate(row.original.deadline)}
        </span>
      );
    },
  },
];
