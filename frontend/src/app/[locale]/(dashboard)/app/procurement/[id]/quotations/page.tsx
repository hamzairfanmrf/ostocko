'use client';

import { useMemo, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FileText, ShoppingCart, ChevronRight, SearchX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from '@/lib/toast';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent } from '@/components/shared/Card';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/shared/Button';
import { Pagination } from '@/components/shared/Pagination';
import { QuotationsListSkeleton } from '@/components/shared/skeletons';
import { EmptyState } from '@/components/shared/EmptyState';
import { InlineNotice } from '@/components/shared/InlineNotice';
import { ActionMenuCell } from '@/components/shared/DataTable';
import { QuotationItemsTable } from '@/components/procurement/QuotationItemsTable';
import {
  useUrgentWinners,
  UrgentQuotationBadgesRow,
} from '@/components/procurement/UrgentQuotationBadges';
import { ROUTES } from '@/constants/routes';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import { useRfq } from '@/hooks/useRFQs';
import { useRfqQuotations } from '@/hooks/useQuotations';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useRfqAcceptedQuotations, useAcceptQuotations } from '@/hooks/useAcceptQuotations';
import { useRfqPurchaseOrders } from '@/hooks/usePurchaseOrders';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { useAuth } from '@/lib/auth';
import {
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_VARIANTS,
  type QuotationStatus,
  type RfqItem,
  type AwardAllocation,
} from '@/types/rfq';
import {
  PURCHASE_ORDER_STATUS_LABELS,
  PURCHASE_ORDER_STATUS_VARIANTS,
} from '@/types/purchase-order';

const ACCEPTABLE_STATUSES = ['SENT', 'IN_REVIEW'];

function getQuotationStatusLabel(status: string, t: (key: string) => string): string {
  const keyMap: Record<string, string> = {
    DRAFT: 'quotationStatusDraft',
    SUBMITTED: 'quotationStatusSubmitted',
    IN_REVIEW: 'quotationStatusInReview',
    APPROVED: 'quotationStatusApproved',
    REJECTED: 'quotationStatusRejected',
    CANCELLED: 'quotationStatusCancelled',
    CLOSED: 'quotationStatusClosed',
  };
  const key = keyMap[status];
  if (key) {
    const translated = t(key);
    if (translated !== key) return translated;
  }
  return (QUOTATION_STATUS_LABELS as Record<string, string>)[status] ?? status;
}

function getPurchaseOrderStatusLabel(status: string, t: (key: string) => string): string {
  const keyMap: Record<string, string> = {
    PENDING: 'poStatusPending',
    CONFIRMED: 'poStatusConfirmed',
    DELIVERED: 'poStatusDelivered',
    CANCELLED: 'poStatusCancelled',
  };
  const key = keyMap[status];
  if (key) {
    const translated = t(key);
    if (translated !== key) return translated;
  }
  return (PURCHASE_ORDER_STATUS_LABELS as Record<string, string>)[status] ?? status;
}

function RfqQuotationsPage() {
  const params = useParams();
  const router = useRouter();
  const { user, can } = useAuth();
  const t = useTranslations('procurement');
  const tEmpty = useTranslations('empty');
  const id = params?.id as string | undefined;
  const isPharmacy = user?.organization?.type === 'PHARMACY';

  const { data: rfq, isLoading: rfqLoading, isError: rfqError } = useRfq(id);
  const {
    page: quotationsPage,
    pageSize: quotationsLimit,
    debouncedSearch,
    setSearch,
    setPage: setQuotationsPage,
    setPageSize: setQuotationsLimit,
  } = useRouteListState(20, 'createdAt', 'desc');
  const {
    data: quotationsResult,
    isLoading: quotationsLoading,
    isError: quotationsError,
  } = useRfqQuotations(id, {
    page: quotationsPage,
    limit: quotationsLimit,
    sortBy: 'createdAt',
    order: 'desc',
    search: debouncedSearch || undefined,
  });
  const quotationRows = quotationsResult?.data;
  const quotationsMeta = quotationsResult?.meta;
  const isUrgentRfq = rfq?.type === 'URGENT';
  // URGENT requests skip the side-by-side comparison page — badges on each
  // quotation card carry the "comparison" (best price/expiry/discount).
  const urgentWinners = useUrgentWinners(quotationRows ?? []);
  const {
    data: acceptedAllocations,
    isLoading: allocationsLoading,
  } = useRfqAcceptedQuotations(id);
  const { data: purchaseOrders } = useRfqPurchaseOrders(id);

  const { data: entitlementCheck } = useEntitlementCheck('rfq', { enabled: isPharmacy });
  const [paywallOpen, setPaywallOpen] = useState(false);

  const acceptQuotationsMutation = useAcceptQuotations();

  const isRfqClosed = rfq?.status === 'CLOSED' || rfq?.status === 'FINALIZED';
  const isAcceptable = isPharmacy && can('award.create') && rfq && ACCEPTABLE_STATUSES.includes(rfq.status);

  const [acceptInputs, setAcceptInputs] = useState<Record<string, number>>({});

  const acceptMap = useMemo(() => {
    if (!acceptedAllocations) return new Map<string, AwardAllocation>();
    const map = new Map<string, AwardAllocation>();
    for (const a of acceptedAllocations) {
      const key = `${a.quotationItem.id}`;
      map.set(key, a);
    }
    return map;
  }, [acceptedAllocations]);

  const rfqItemMap = useMemo(() => {
    if (!rfq?.items) return new Map<string, RfqItem>();
    return new Map(rfq.items.map((item) => [item.id, item]));
  }, [rfq]);

  const handleAcceptChange = useCallback((quotationItemId: string, value: string) => {
    const num = parseInt(value, 10);
    setAcceptInputs((prev) => {
      const next = { ...prev };
      if (num > 0 && !isNaN(num)) {
        next[quotationItemId] = num;
      } else {
        delete next[quotationItemId];
      }
      return next;
    });
  }, []);

  const handleAcceptQuotations = useCallback(() => {
    if (!id) return;

    if (entitlementCheck && (!entitlementCheck.allowed || entitlementCheck.limitReached)) {
      setPaywallOpen(true);
      return;
    }

    // Cast all quantities to proper integers before building the payload.
    // The HTML <input type="number"> can yield a string in some browsers;
    // sending a string causes the backend @IsInt() validator to reject it.
    const allocations = Object.entries(acceptInputs)
      .filter(([, qty]) => qty > 0)
      .map(([quotationItemId, rawQty]) => ({
        quotationItemId,
        awardedQuantity: Math.round(Number(rawQty)),
      }));

    if (allocations.length === 0) {
      toast.error(t('enterQuantityForAtLeastOne'));
      return;
    }

    // Client-side guard: ensure all are valid positive integers.
    const hasInvalid = allocations.some(
      (a) => !Number.isInteger(a.awardedQuantity) || a.awardedQuantity < 1,
    );
    if (hasInvalid) {
      toast.error(t('enterValidWholeNumbers'));
      return;
    }

    acceptQuotationsMutation.mutate({ rfqId: id, data: { allocations } });
  }, [id, t, acceptInputs, acceptQuotationsMutation, entitlementCheck]);


  const isLoading = rfqLoading || quotationsLoading || allocationsLoading;
  const isError = rfqError || quotationsError;

  if (isLoading) return <QuotationsListSkeleton />;

  if (isError || !rfq) {
    return (
      <PageContainer>
        <PageHeader
          title={t('viewQuotations')}
          breadcrumb={[
            { label: t('title'), href: ROUTES.PROCUREMENT },
            { label: t('viewQuotations') },
          ]}
        />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ShoppingCart className="text-destructive mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('failedToLoad')}</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            {t('unexpectedError')}
          </p>
          <Button variant="outline" onClick={() => router.push(ROUTES.PROCUREMENT)}>
            {t('backToProcurement')}
          </Button>
        </div>
      </PageContainer>
    );
  }

  const poCount = purchaseOrders?.length ?? 0;
  const hasPurchaseOrders = poCount > 0;
  const quotationTotal = quotationsMeta?.total ?? quotationRows?.length ?? 0;

  return (
    <PageContainer>
      <div className="-mx-3 sm:-mx-6 lg:-mx-8 -mt-3 sm:-mt-6 mb-6 divide-y divide-border border-b border-border empty:hidden">
        {/* Closed RFQ banner — shown when quotations have been accepted */}
        {isRfqClosed && (
          <InlineNotice
            variant="success"
            title={t('quotationsAccepted')}
            message={t('purchaseOrdersCreated', { count: poCount })}
            className="border-0"
            action={
              hasPurchaseOrders ? (
                <a
                  href={ROUTES.PURCHASE_ORDERS}
                  className="text-sm font-medium text-primary hover:underline underline-offset-2 whitespace-nowrap"
                >
                  {t('viewAllPurchaseOrders')}
                </a>
              ) : undefined
            }
          />
        )}

        {/* Compare quotations alert */}
        {isPharmacy && quotationTotal >= 2 && !isUrgentRfq && !isRfqClosed && (
          <InlineNotice
            variant="info"
            title={t('cannotDecideTitle')}
            message={t('cannotDecideMessage')}
            className="border-0"
            action={
              <Button variant="outline" size="sm" onClick={() => router.push(ROUTES.PROCUREMENT_QUOTATIONS_COMPARE(rfq.id))}>
                {t('compareQuotations')}
              </Button>
            }
          />
        )}
      </div>

      <PageHeader
        title={t('quotationsTitle', { rfqNumber: rfq.rfqNumber })}
        description={rfq.title}
        backHref={ROUTES.PROCUREMENT_DETAIL(rfq.id)}
        breadcrumb={[
          { label: t('title'), href: ROUTES.PROCUREMENT },
          { label: (rfq.rfqNumber && rfq.rfqNumber.length < 20) ? rfq.rfqNumber : rfq.title, href: ROUTES.PROCUREMENT_DETAIL(rfq.id) },
          { label: t('viewQuotations') },
        ]}
        actions={
          isPharmacy && quotationTotal >= 2 && !isUrgentRfq ? (
            <ActionMenuCell
              actions={[
                {
                  label: t('compareQuotations'),
                  onClick: () => router.push(ROUTES.PROCUREMENT_QUOTATIONS_COMPARE(rfq.id)),
                },
              ]}
            />
          ) : undefined
        }
      />



      {!quotationRows || quotationRows.length === 0 ? (
        <EmptyState
          icon={debouncedSearch ? SearchX : FileText}
          title={debouncedSearch ? tEmpty('noResultsTitle') : t('noQuotations')}
          description={
            debouncedSearch ? tEmpty('noResultsDesc') : t('noQuotationsDesc')
          }
          cta={
            debouncedSearch
              ? {
                  label: tEmpty('clearFilters'),
                  onClick: () => setSearch(''),
                }
              : {
                  label: t('backToProcurement'),
                  onClick: () => router.push(ROUTES.PROCUREMENT_DETAIL(rfq.id)),
                }
          }
        />
      ) : (
        <div className="space-y-6">
          {[...quotationRows]
            .sort((a, b) => {
              const aRec = urgentWinners.recommended === a.id ? -1 : 0;
              const bRec = urgentWinners.recommended === b.id ? -1 : 0;
              return aRec - bRec;
            })
            .map((quotation) => (
            <Card key={quotation.id}>
              <div className="flex flex-col gap-2 px-4 py-3 border-b border-b-border sm:gap-3 sm:px-6 sm:py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <div className="shrink-0">
                      <OrgAvatar
                        name={quotation.organization?.name ?? quotation.externalSupplier?.name ?? '—'}
                        logoUrl={quotation.organization?.logoUrl}
                        size={32}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base sm:text-lg font-semibold text-foreground truncate max-w-full">
                        {quotation.organization?.id ? (
                          <OrgIdentityPopover
                            orgId={quotation.organization.id}
                            name={quotation.organization.name}
                          >
                            <span className="truncate hover:underline">
                              {quotation.organization.name}
                            </span>
                          </OrgIdentityPopover>
                        ) : (
                          <span>{quotation.organization?.name ?? quotation.externalSupplier?.name ?? '—'}</span>
                        )}
                      </h3>
                      {(quotation.organization?.email || quotation.externalSupplier?.email) && (
                        <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">
                          {quotation.organization?.email ?? quotation.externalSupplier?.email}
                        </p>
                      )}
                    </div>
                  </div>
                  {quotation.submittedAt && (
                    <p className="text-[10px] sm:text-xs text-muted-foreground shrink-0 mt-1 ml-11">
                      {new Date(quotation.submittedAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
                
                <div className="w-full sm:w-auto sm:flex sm:justify-end shrink-0 mt-2 sm:mt-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      variant={QUOTATION_STATUS_VARIANTS[quotation.status as QuotationStatus] ?? 'muted'}
                      label={getQuotationStatusLabel(quotation.status, t)}
                      dot
                    />
                    <button
                      type="button"
                      onClick={() => router.push(ROUTES.QUOTATION_DETAIL(quotation.id))}
                      className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
              {isUrgentRfq && (
                <div className="px-6 pt-3">
                  <UrgentQuotationBadgesRow
                    quotationId={quotation.id}
                    winners={urgentWinners}
                  />
                </div>
              )}
              <CardContent className="p-0">
                <QuotationItemsTable
                  items={quotation.items}
                  rfqItemMap={rfqItemMap}
                  isAcceptable={isAcceptable ?? false}
                  isRfqClosed={isRfqClosed ?? false}
                  acceptMap={acceptMap}
                  onAcceptChange={handleAcceptChange}
                />
              </CardContent>
              {quotation.notes && (
                <CardContent className="border-t border-border">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {t('notes')}
                    </span>
                    <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">
                      {quotation.notes}
                    </p>
                  </div>
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}

      {quotationTotal > 0 && (
        <Pagination
          currentPage={quotationsPage}
          totalPages={quotationsMeta?.totalPages ?? 1}
          pageSize={quotationsLimit}
          totalItems={quotationTotal}
          onPageChange={setQuotationsPage}
          onPageSizeChange={(size) => {
            setQuotationsLimit(size);
            setQuotationsPage(1);
          }}
          pageSizeOptions={[1, 10, 20, 50]}
        />
      )}

      {/* Accept Quotations action — only visible when RFQ is in an acceptable status, there are quotations, and items are selected to award */}
      {isAcceptable && !isRfqClosed && quotationTotal > 0 && Object.keys(acceptInputs).length > 0 && (
        <div className="mt-6 flex items-center justify-end gap-3">
          <Button
            onClick={handleAcceptQuotations}
            isLoading={acceptQuotationsMutation.isPending}
          >
            {t('awardQuotations')}
          </Button>
        </div>
      )}

      {/* Purchase Orders list for this RFQ */}
      {hasPurchaseOrders && purchaseOrders && (
        <div className="mt-8">
          <h3 className="text-base font-semibold text-foreground mb-3">{t('purchaseOrdersForRfq')}</h3>
          <div className="space-y-3">
            {purchaseOrders.map((po) => (
              <button
                key={po.id}
                type="button"
                onClick={() => router.push(ROUTES.PURCHASE_ORDER_DETAIL(po.id))}
                className="w-full flex items-center justify-between p-4 rounded-card border bg-card hover:bg-muted/30 transition-colors text-left cursor-pointer"
              >
                <div>
                  <p className="font-medium text-foreground">{po.poNumber}</p>
                  <p className="text-sm text-muted-foreground">{po.supplierOrg?.name ?? po.externalSupplier?.name ?? t('unknownSupplier')} &bull; {po.items.length} {po.items.length !== 1 ? t('items') : t('items')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    variant={PURCHASE_ORDER_STATUS_VARIANTS[po.status] ?? 'muted'}
                    label={getPurchaseOrderStatusLabel(po.status, t)}
                    dot
                  />
                  <ChevronRight size={14} className="text-muted-foreground" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <PaywallModal
        isOpen={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        feature="rfq"
        intent="create"
      />
    </PageContainer>
  );
}

export default RfqQuotationsPage;
