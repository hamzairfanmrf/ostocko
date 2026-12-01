'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRight, FileText, History, ShoppingCart } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { DataTable, ActionMenuCell } from '@/components/shared/DataTable';
import { SectionTable } from '@/components/shared/SectionTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { VersionTag } from '@/components/shared/VersionTag';
import { Button } from '@/components/shared/Button';
import { RfqDetailSkeleton } from '@/components/shared/skeletons';
import { ROUTES } from '@/constants/routes';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { formatCurrency } from '@/lib/utils';
import { useQuotation, useReviseQuotation, useQuotationHistory } from '@/hooks/useQuotations';
import {
  useSendQuotation,
  useStartReview,
  useApproveQuotation,
  useRejectQuotation,
  useCancelQuotation,
  useCloseQuotation,
} from '@/hooks/useQuotations';
import { useRfq } from '@/hooks/useRFQs';

import { useAuth } from '@/lib/auth';
import {
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_VARIANTS,
  type RfqItem,
  type QuotationStatus,
} from '@/types/rfq';
import { requestedItemColumns, quotationItemColumns } from './columns';

export default function QuotationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const t = useTranslations('quotations');
  const id = params?.id as string | undefined;

  const { data: quotation, isLoading, isError, error } = useQuotation(id);
  const { data: rfq } = useRfq(quotation?.rfqId);

  const sendMutation = useSendQuotation();
  const reviewMutation = useStartReview();
  const approveMutation = useApproveQuotation();
  const rejectMutation = useRejectQuotation();
  const cancelMutation = useCancelQuotation();
  const closeMutation = useCloseQuotation();
  const reviseMutation = useReviseQuotation();
  const { data: versionHistory } = useQuotationHistory(id);

  const isSupplier = user?.organization?.type === 'SUPPLIER';
  const isPharmacy = user?.organization?.type === 'PHARMACY';

  const status = quotation?.status as QuotationStatus | undefined;

  const MAX_QUOTATION_VERSIONS = 5;
  const version = quotation?.version ?? 0;

  // Supplier can edit DRAFT quotations directly, or SUBMITTED quotations (creates a new version draft)
  const canEdit = isSupplier && (
    status === 'DRAFT' ||
    (status === 'SUBMITTED' && version < MAX_QUOTATION_VERSIONS)
  );

  // Workflow action availability
  const canSend = isSupplier && status === 'DRAFT';
  const canCancel = (isSupplier && (status === 'DRAFT' || status === 'SUBMITTED')) ||
    (isPharmacy && (status === 'SUBMITTED' || status === 'IN_REVIEW'));
  const canReview = isPharmacy && status === 'SUBMITTED';
  const canApprove = isPharmacy && status === 'IN_REVIEW';
  const canReject = isPharmacy && status === 'IN_REVIEW';
  const canClose = isPharmacy && (status === 'APPROVED' || status === 'REJECTED');

  const [showRequested, setShowRequested] = useState(false);

  const rfqItemMap = useMemo(() => {
    const map = new Map<string, RfqItem>();
    rfq?.items?.forEach(item => map.set(item.id, item));
    return map;
  }, [rfq]);

  const tc = useTranslations('procurement');



  if (isLoading) return <RfqDetailSkeleton />;

  if (isError || !quotation) {
    return (
      <PageContainer>
        <PageHeader
          title={t('title')}
          backHref={ROUTES.QUOTATIONS}
          breadcrumb={[
            { label: t('title'), href: ROUTES.QUOTATIONS },
            { label: t('title') },
          ]}
        />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <FileText className="text-destructive mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('failedToLoad')}</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            {(error as Error)?.message || 'An unexpected error occurred.'}
          </p>
          <Button variant="outline" onClick={() => router.push(ROUTES.QUOTATIONS)}>
            {t('backToQuotations')}
          </Button>
        </div>
      </PageContainer>
    );
  }

  const currentStatus = status as QuotationStatus;

  const handleAction = (action: () => void) => {
    if (!id) return;
    action();
  };

  return (
    <PageContainer>
      <PageHeader
        title={`${t('title')} ${quotation.rfq?.rfqNumber ?? ''}`}
        description={quotation.rfq?.title ?? ''}
        backHref={ROUTES.QUOTATIONS}
        breadcrumb={[
          { label: t('title'), href: ROUTES.QUOTATIONS },
          { label: (quotation.rfq?.rfqNumber && quotation.rfq.rfqNumber.length < 20) ? quotation.rfq.rfqNumber : (quotation.rfq?.title ?? t('title')) },
        ]}
            actions={
              <ActionMenuCell
                actions={[
                  ...(canEdit ? [{
                    label: t('edit'),
                    onClick: () => {
                      if (!quotation) return;
                      if (quotation.status === 'DRAFT') {
                        router.push(ROUTES.QUOTATION_EDIT(id!));
                      } else {
                        reviseMutation.mutate(id!, {
                          onSuccess: (result) => router.push(ROUTES.QUOTATION_EDIT(result.id)),
                        });
                      }
                    },
                  }] : []),
              ...(canSend ? [{ label: t('send'), onClick: () => handleAction(() => sendMutation.mutate(id!)) }] : []),
              ...(canReview ? [{ label: t('startReview'), onClick: () => handleAction(() => reviewMutation.mutate(id!)) }] : []),
              ...(canApprove ? [{ label: t('approve'), onClick: () => handleAction(() => approveMutation.mutate(id!)) }] : []),
              ...(canReject ? [{ label: t('reject'), onClick: () => handleAction(() => rejectMutation.mutate(id!)), destructive: true }] : []),
              ...(canClose ? [{ label: t('close'), onClick: () => handleAction(() => closeMutation.mutate(id!)) }] : []),
              ...(canCancel ? [{ label: t('cancel'), onClick: () => handleAction(() => cancelMutation.mutate(id!)), destructive: true }] : []),
            ]}
          />
        }
      />

      <div className="space-y-6">
        <Card>
          <CardHeader
            title={t('quotationDetails')}
            action={
              <StatusBadge
                variant={QUOTATION_STATUS_VARIANTS[currentStatus]}
                label={QUOTATION_STATUS_LABELS[currentStatus]}
                dot
              />
            }
          />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Version
                </span>
                <div className="mt-1">
                  <VersionTag version={quotation.version} showLabel />
                </div>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('submitted')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {quotation.submittedAt ? new Date(quotation.submittedAt).toLocaleDateString() : '\u2014'}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('deliveryDate')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {quotation.deliveryDate ? new Date(quotation.deliveryDate).toLocaleDateString() : '\u2014'}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('validUntil')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString() : '\u2014'}
                </p>
              </div>
            </div>
            {quotation.notes && (
              <div className="mt-4">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('notes')}
                </span>
                <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">
                  {quotation.notes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title={t('supplierInfo')} />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('supplierName')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {quotation.organization?.id ? (
                    <OrgIdentityPopover
                      orgId={quotation.organization.id}
                      name={quotation.organization.name}
                    >
                      <span>{quotation.organization.name}</span>
                    </OrgIdentityPopover>
                  ) : (
                    quotation.organization?.name ??
                    quotation.externalSupplier?.name ??
                    (quotation.createdBy
                      ? `${quotation.createdBy.firstName} ${quotation.createdBy.lastName}`
                      : '—')
                  )}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('email')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {quotation.organization?.email ?? quotation.externalSupplier?.email ?? quotation.createdBy?.email ?? '—'}
                </p>
              </div>
              {quotation.externalSupplier && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t('supplierType')}
                  </span>
                  <p className="text-sm text-foreground mt-0.5">
                    External Supplier
                  </p>
                </div>
              )}
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('contactPerson')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {quotation.createdBy ? `${quotation.createdBy.firstName} ${quotation.createdBy.lastName}` : '—'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <SectionTable card
          title={t('lineItemsWithCount', { count: quotation.items.length })}
          columns={showRequested ? requestedItemColumns : quotationItemColumns}
          data={quotation.items}
          meta={{ rfqItemMap, t, tc }}
          mobileView="cards"
          mobileColumns={['product', 'unitPrice', 'availability', 'notes']}
          emptyState={
            <EmptyState
              icon={ShoppingCart}
              title={t('noItemsInQuotation')}
              description={t('noItemsInQuotationDesc')}
            />
          }
          headerAction={
            <div className="flex items-center rounded-lg border border-border p-0.5 bg-muted/30">
              <button
                type="button"
                onClick={() => setShowRequested(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  !showRequested
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('quoted')}
              </button>
              <button
                type="button"
                onClick={() => setShowRequested(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  showRequested
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('requested')}
              </button>
            </div>
          }
        />

        {versionHistory && versionHistory.versions.length > 0 && (
          <SectionTable card
            title={t('versionHistory')}
            columns={[
              { accessorKey: 'version', header: t('version') as string, cell: ({ row }) => <VersionTag version={row.original.version} compact /> },
              { accessorKey: 'status', header: t('status') as string, cell: ({ row }) => {
                const s = row.original.status as QuotationStatus;
                return <StatusBadge variant={QUOTATION_STATUS_VARIANTS[s] ?? 'muted'} label={QUOTATION_STATUS_LABELS[s] ?? s} dot />;
              }},
              { id: 'changes', header: t('changes') as string, cell: ({ row }) => {
                const count = row.original.changes?.length ?? 0;
                if (count === 0) return <span className="text-xs text-muted-foreground">-</span>;
                return <span className="text-xs font-medium text-amber-600">{t('changeCount', { count })}</span>;
              }},
              { id: 'total', header: t('total') as string, cell: ({ row }) => {
                const total = row.original.items.reduce((sum, item) => sum + Number(item.unitPrice), 0);
                const itemsCurrency = row.original.items[0]?.currency;
                return <span className="text-muted-foreground">{formatCurrency(total, itemsCurrency)}</span>;
              }},
              { accessorKey: 'submittedAt', header: t('submitted') as string, cell: ({ row }) => (
                <span className="text-muted-foreground text-sm">
                  {row.original.submittedAt ? new Date(row.original.submittedAt).toLocaleDateString() : '\u2014'}
                </span>
              )},
              { id: 'current', header: '', cell: ({ row }) => (
                row.original.id === quotation.id
                  ? <span className="text-xs font-medium text-primary">{t('current')}</span>
                  : null
              )},
            ]}
            data={[...versionHistory.versions].sort((a, b) => b.version - a.version)}
            renderSubComponent={(v) => (
              <div className="space-y-5 py-3">
                {v.changes && v.changes.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 px-4">{t('changes')}</h4>
                    <DataTable
                      stickyHeader={false}
                      columns={[
                        { id: 'item', header: t('product') as string, cell: ({ row }) => (<span className="font-medium text-foreground">{row.original.itemId ? (rfqItemMap.get(row.original.itemId)?.productName ?? t('product')) : '\u2014'}</span>) },
                        { id: 'field', header: t('field') as string, cell: ({ row }) => (<span className="text-muted-foreground capitalize">{row.original.field}</span>) },
                        { id: 'from', header: t('from') as string, cell: ({ row }) => (<span className="text-muted-foreground line-through">{row.original.from ?? '\u2014'}</span>) },
                        { id: 'arrow', header: '', cell: () => <ArrowRight size={12} className="text-muted-foreground/40" /> },
                        { id: 'to', header: t('to') as string, cell: ({ row }) => (<span className="font-medium text-foreground">{row.original.to ?? '\u2014'}</span>) },
                      ]}
                      data={v.changes}
                    />
                  </div>
                )}
                {v.items.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 px-4">{t('lineItems')}</h4>
                    <DataTable
                      stickyHeader={false}
                      columns={[
                        { id: 'product', header: t('product') as string, cell: ({ row }) => (<span className="font-medium text-foreground">{rfqItemMap.get(row.original.rfqItemId)?.productName ?? row.original.rfqItemId}</span>) },
                        { id: 'unitPrice', header: t('unitPrice') as string, cell: ({ row }) => (<span className="font-mono text-foreground">{formatCurrency(Number(row.original.unitPrice), row.original.currency)}</span>) },
                        { id: 'availableQty', header: t('availableQty') as string, cell: ({ row }) => (<span className="text-muted-foreground">{row.original.availableQuantity ?? '\u2014'}</span>) },
                        { id: 'discount', header: t('discount') as string, cell: ({ row }) => (<span className="text-muted-foreground">{row.original.discountPercent ? `${row.original.discountPercent}%` : '\u2014'}</span>) },
                        { id: 'freeUnits', header: t('freeUnits') as string, cell: ({ row }) => (<span className="text-muted-foreground">{row.original.freeUnits ? `+${row.original.freeUnits}` : '\u2014'}</span>) },
                        { id: 'availability', header: t('availability') as string, cell: ({ row }) => (
                          <StatusBadge
                            variant={row.original.availability === 'FULL' ? 'success' : row.original.availability === 'PARTIAL' ? 'warning' : 'destructive'}
                            label={row.original.availability === 'FULL' ? tc('availabilityFull') : row.original.availability === 'PARTIAL' ? tc('availabilityPartial') : tc('availabilityUnavailable')}
                            dot
                          />
                        )},
                      ]}
                      data={v.items}
                    />
                  </div>
                )}
              </div>
            )}
            headerAction={
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <History size={16} />
                <span>{t('versionCount', { count: versionHistory.versions.length })}</span>
              </div>
            }
          />
        )}
      </div>
    </PageContainer>
  );
}
