// @ts-nocheck
'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { Pagination } from '@/components/shared/Pagination';
import { formatDateTime } from '@/lib/date';
import type { VerificationHistoryEntry } from '@/types/verification';

interface VerificationLogCardProps {
  history: VerificationHistoryEntry[];
  total: number;
  totalPages: number;
  page: number;
  pageSize: number;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
}

function statusKey(status?: string) {
  if (!status) return null;
  const camel = status
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return `status${camel}` as
    | 'statusPendingVerification'
    | 'statusUnderReview'
    | 'statusActionRequired'
    | 'statusVerified'
    | 'statusBlocked'
    | 'statusSuspended';
}

function actorName(
  entry: VerificationHistoryEntry,
  t: ReturnType<typeof useTranslations<'adminVerificationDetail'>>,
): string {
  return entry.user
    ? `${entry.user.firstName} ${entry.user.lastName}`
    : t('system');
}

export function VerificationLogCard({
  history,
  total,
  totalPages,
  page,
  pageSize,
  isLoading = false,
  onPageChange,
}: VerificationLogCardProps) {
  const t = useTranslations('adminVerificationDetail');
  const tStatus = useTranslations('verification');

  const statusLabel = (status?: string) => {
    const key = statusKey(status);
    return key ? tStatus(key) : null;
  };

  const columns: ColumnDef<VerificationHistoryEntry>[] = [
    {
      id: 'action',
      header: t('logActionColumn') as string,
      cell: ({ row }) => {
        const entry = row.original;
        const from = statusLabel(entry.changes?.from);
        const to = statusLabel(entry.changes?.to);
        const subtitle =
          from && to ? `${from} → ${to}` : (entry.changes?.reason ?? null);
        return (
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {actionLabel(entry.action, t)}
            </p>
            {subtitle && (
              <p className="text-xs text-muted-foreground truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        );
      },
    },
    {
      id: 'actor',
      header: t('logWhoColumn') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {actorName(row.original, t)}
        </span>
      ),
    },
    {
      id: 'createdAt',
      header: t('logWhenColumn') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatDateTime(row.original.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title={t('verificationLog')}
        subtitle={
          !isLoading && total > 0
            ? t('verificationLogCount', { count: total })
            : undefined
        }
      />
      <CardContent className="p-0">
        <DataTable
          columns={columns}
          data={history}
          isLoading={isLoading}
          renderSubComponent={(entry) => (
            <VerificationLogDetails entry={entry} t={t} tStatus={tStatus} />
          )}
          getRowCanExpand={() => true}
          emptyState={
            <EmptyState
              icon={History}
              title={t('verificationLogEmptyTitle')}
              description={t('verificationLogEmptyDesc')}
            />
          }
        />
        <div className="px-6 pb-6">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={total}
            onPageChange={onPageChange}
            disabled={isLoading}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function VerificationLogDetails({
  entry,
  t,
  tStatus,
}: {
  entry: VerificationHistoryEntry;
  t: ReturnType<typeof useTranslations<'adminVerificationDetail'>>;
  tStatus: ReturnType<typeof useTranslations<'verification'>>;
}) {
  const fromKey = statusKey(entry.changes?.from);
  const toKey = statusKey(entry.changes?.to);
  const fromLabel = fromKey ? tStatus(fromKey) : null;
  const toLabel = toKey ? tStatus(toKey) : null;
  const statusChange =
    fromLabel && toLabel
      ? `${fromLabel} → ${toLabel}`
      : (fromLabel ?? toLabel ?? null);

  const details: { label: string; value: string | null; wrap?: boolean }[] = [
    { label: t('logDetailWho'), value: actorName(entry, t) },
    { label: t('logDetailWhen'), value: formatDateTime(entry.createdAt) },
    { label: t('logDetailAction'), value: actionLabel(entry.action, t) },
    { label: t('logDetailStatusChange'), value: statusChange },
    {
      label: t('logDetailReason'),
      value: entry.changes?.reason ?? null,
      wrap: true,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
      {details.map((detail) => (
        <div key={detail.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{detail.label}</dt>
          <dd
            className={`text-sm font-medium text-foreground mt-0.5 ${
              detail.wrap ? 'whitespace-pre-wrap break-words' : 'truncate'
            }`}
          >
            {detail.value ?? '—'}
          </dd>
        </div>
      ))}
    </div>
  );
}

function actionLabel(
  action: string,
  t: ReturnType<typeof useTranslations<'adminVerificationDetail'>>,
): string {
  const keyMap: Record<string, string> = {
    APPROVE: 'logActionApprove',
    REQUEST_CHANGES: 'logActionRequestChanges',
    REJECT: 'logActionReject',
    BLOCK: 'logActionBlock',
    SUSPEND: 'logActionSuspend',
    UPDATE: 'logActionUpdate',
    CREATE: 'logActionCreate',
  };
  const key = keyMap[action] ?? 'logActionUpdate';
  return t(key as 'logActionUpdate');
}
