'use client';

import { useParams, useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { useDebounce } from '@/hooks/useDebounce';
import { ShoppingCart, UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { ActionMenuCell } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
} from '@/components/shared/FilterPopover';
import type { ContextMenuItem } from '@/components/shared/ContextMenu';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/shared/Button';
import { Pagination } from '@/components/shared/Pagination';
import { SearchInput } from '@/components/shared/SearchInput';
import { SectionTable } from '@/components/shared/SectionTable';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { RfqDetailSkeleton } from '@/components/shared/skeletons';
import { ROUTES } from '@/constants/routes';
import { useRfq, useRfqItems, useRfqSuppliers, useSendRfq, useCloseRfq, useCancelRfq, useReopenRfq, useResendRfqInvite } from '@/hooks/useRFQs';
import { useRfqAcceptedQuotations } from '@/hooks/useAcceptQuotations';

import { RfqWizard } from '@/components/procurement/RfqWizard';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import {
  RFQ_STATUS_LABELS,
  RFQ_STATUS_VARIANTS,
} from '@/types/rfq';
import type { RfqStatus, RfqSupplierRow } from '@/types/rfq';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import { rfqItemColumns } from '@/app/[locale]/(dashboard)/app/procurement/[id]/columns';
import { CatalogMappingSheet } from '@/components/procurement/CatalogMappingSheet';
import type { CatalogMapping } from '@/components/procurement/CatalogMappingSheet';
import { AddRfqSuppliersSheet } from '@/components/procurement/AddRfqSuppliersSheet';
import { PaywallTeaserCard } from '@/components/billing/PaywallTeaserCard';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import type { Supplier } from '@/hooks/useSuppliers';
import { RfqMetaEditSheet } from '@/components/procurement/RfqMetaEditSheet';
import { UrgentQuotationSheet } from '@/components/quotations/UrgentQuotationSheet';
import { UrgentComparisonSheet } from '@/components/quotations/UrgentComparisonSheet';
import { UrgentQuotationsListSheet } from '@/components/procurement/UrgentQuotationsListSheet';
import { UrgentOrderSheet } from '@/components/procurement/UrgentOrderSheet';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';

const SUPPLIER_STATUS_OPTIONS = [
  'INVITED',
  'VIEWED',
  'STARTED',
  'SUBMITTED',
  'DECLINED',
  'EXPIRED',
].map((value) => ({ value, label: value }));

interface ExternalInvitation {
  id: string;
  status: string;
  externalSupplier: {
    id: string;
    name: string;
    email: string | null;
    contactPerson: string | null;
  };
  _count?: {
    catalogMappingItems: number;
  };
}

interface MappingApiItem {
  rfqItemId: string;
  catalogProductId: string;
  catalogProduct: {
    catalogId: string;
  };
  productName: string;
  rfqItem: {
    productName: string;
  };
  unitPrice: string;
}

function RfqDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, can } = useAuth();
  const t = useTranslations('procurement');
  const tFilters = useTranslations('filters');
  const id = params?.id as string | undefined;
  const [editMode] = useState(false);
  const [editingExternalSupplier, setEditingExternalSupplier] = useState<Supplier | null>(null);
  const [existingMapping, setExistingMapping] = useState<CatalogMapping | undefined>(undefined);
  const [itemsSearch, setItemsSearch] = useState('');
  const debouncedItemsSearch = useDebounce(itemsSearch, 500);
  const [suppliersSearch, setSuppliersSearch] = useState('');
  const debouncedSuppliersSearch = useDebounce(suppliersSearch, 500);
  const [suppliersStatus, setSuppliersStatus] = useState('');
  const [suppliersStatusDraft, setSuppliersStatusDraft] = useState('');
  const [suppliersFilterOpen, setSuppliersFilterOpen] = useState(false);
  const [addSuppliersOpen, setAddSuppliersOpen] = useState(false);
  const [itemsPage, setItemsPage] = useState(1);
  const [itemsLimit, setItemsLimit] = useState(20);
  const [itemsSort, setItemsSort] = useState<SortingState>([]);
  const [suppliersPage, setSuppliersPage] = useState(1);
  const [suppliersLimit, setSuppliersLimit] = useState(20);
  const [suppliersSort, setSuppliersSort] = useState<SortingState>([]);

  const isPharmacy = user?.organization?.type === 'PHARMACY';

  const { data: quotationEntitlement } = useEntitlementCheck('quotation', {
    enabled: !isPharmacy,
  });
  const [submitPaywallOpen, setSubmitPaywallOpen] = useState(false);
  const [metaEditOpen, setMetaEditOpen] = useState(false);
  const [reviseFromQuotation, setReviseFromQuotation] = useState<{ id: string; version: number } | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [closeErrorOpen, setCloseErrorOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [urgentEditOpen, setUrgentEditOpen] = useState(false);
  const [viewingQuotationsListRfqId, setViewingQuotationsListRfqId] = useState<string | null>(null);
  const [quotationsListInitialAllocations, setQuotationsListInitialAllocations] = useState<Record<string, number> | undefined>();

  const { data: rfq, isLoading, isError, error, refetch } = useRfq(id);
  const { data: acceptedQuotations } = useRfqAcceptedQuotations(id);

  const hasPendingAllocations = useMemo(() => {
    return acceptedQuotations?.some(
      (a) => a.outcomeStatus !== 'DELIVERED' && a.outcomeStatus !== 'CLOSED'
    );
  }, [acceptedQuotations]);

  const sendRfqMutation = useSendRfq();
  const closeRfqMutation = useCloseRfq();
  const cancelRfqMutation = useCancelRfq();
  const reopenRfqMutation = useReopenRfq();
  const resendInviteMutation = useResendRfqInvite();

  const { data: itemsResult, isLoading: itemsLoading } = useRfqItems(
    id,
    {
      page: itemsPage,
      limit: itemsLimit,
      sortBy: itemsSort[0]?.id ?? 'createdAt',
      order: itemsSort[0]?.desc ? 'desc' : 'asc',
      search: debouncedItemsSearch,
    },
  );
  const itemRows = itemsResult?.data;
  const itemsMeta = itemsResult?.meta;
  const {
    data: suppliersResult,
    isLoading: suppliersLoading,
  } = useRfqSuppliers(id, {
    page: suppliersPage,
    limit: suppliersLimit,
    sortBy: suppliersSort[0]?.id ?? 'createdAt',
    order: suppliersSort[0]?.desc ? 'desc' : 'asc',
    search: debouncedSuppliersSearch,
    invitationStatus: suppliersStatus || undefined,
  });
  const supplierRowsData = suppliersResult?.data;
  const suppliersMeta = suppliersResult?.meta;



  const status = (rfq?.status ?? 'DRAFT') as RfqStatus;
  const invitation = rfq?.invitation;
  const hasDeclined = invitation?.status === 'DECLINED';
  const myQuotation = rfq?.myQuotation ?? undefined;
  const hasSubmitted = invitation?.status === 'SUBMITTED' || !!myQuotation;
  const canRespond = !hasSubmitted && !hasDeclined;
  const canSend = isPharmacy && status === 'DRAFT' && can('rfq.update');
  const canEditSuppliers =
    isPharmacy &&
    (status === 'DRAFT' || status === 'SENT' || status === 'IN_REVIEW') &&
    can('rfq.update');
  const canAddSuppliers = canEditSuppliers;
  const canCloseRfq = isPharmacy && (status === 'SENT' || status === 'IN_REVIEW') && can('rfq.update');
  const canCancelRfq = isPharmacy && (status === 'DRAFT' || status === 'SENT' || status === 'IN_REVIEW') && can('rfq.update');
  const canReopenRfq = isPharmacy && status === 'CLOSED' && can('rfq.update');
  const canEditMeta = isPharmacy && (status === 'DRAFT' || status === 'SENT' || status === 'IN_REVIEW') && can('rfq.update');
  const canSubmitQuotation = can('quotation.create');

  const handleEditExternalSupplierMapping = useCallback(async (externalInvitation: ExternalInvitation) => {
    if (!id || !rfq) return;
    
    try {
      const response = await api.get<MappingApiItem[]>(`/api/rfqs/${id}/external-invitations/${externalInvitation.id}/mappings`);
      const mappingData = response.data;
      
      const mapping: CatalogMapping = {
        externalSupplierId: externalInvitation.externalSupplier.id,
        externalSupplierName: externalInvitation.externalSupplier.name,
        catalogIds: [...new Set<string>(mappingData.map((item) => item.catalogProduct.catalogId))],
        mappedItems: mappingData.map((item) => ({
          rfqItemId: item.rfqItemId,
          catalogProductId: item.catalogProductId,
          catalogId: item.catalogProduct.catalogId,
          rfqItemName: item.rfqItem.productName,
          catalogProductName: item.productName,
          unitPrice: parseFloat(item.unitPrice),
        })),
      };
      
      setExistingMapping(mapping);
      setEditingExternalSupplier({
        id: externalInvitation.externalSupplier.id,
        name: externalInvitation.externalSupplier.name,
        email: externalInvitation.externalSupplier.email,
        phone: null,
        address: null,
        city: null,
        municipality: null,
        state: null,
        country: null,
        pinCode: null,
        taxId: null,
        website: null,
        type: 'EXTERNAL',
        contactPerson: externalInvitation.externalSupplier.contactPerson,
        contactEmail: null,
        contactPhone: null,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Failed to fetch mapping:', error);
    }
  }, [id, rfq]);

  const handleSaveMapping = async (mapping: CatalogMapping) => {
    if (!id || !rfq) return;
    
    const externalInvitation = rfq.externalInvitations?.find(
      (inv: ExternalInvitation) => inv.externalSupplier.id === mapping.externalSupplierId
    );
    
    if (!externalInvitation) return;
    
    try {
      await api.put(
        `/api/rfqs/${id}/external-invitations/${externalInvitation.id}/mappings`,
        {
          catalogIds: mapping.catalogIds,
          mappedItems: mapping.mappedItems.map(item => ({
            rfqItemId: item.rfqItemId,
            catalogProductId: item.catalogProductId,
          })),
        }
      );
      
      setEditingExternalSupplier(null);
      setExistingMapping(undefined);
      refetch();
    } catch (error) {
      console.error('Failed to update mapping:', error);
    }
  };


  const supplierRows = useMemo(() => {
    // Only allow resend when RFQ is SENT or IN_REVIEW and the supplier hasn't
    // submitted or declined yet.
    const canResendFor = (status: string) =>
      isPharmacy &&
      (rfq?.status === 'SENT' || rfq?.status === 'IN_REVIEW') &&
      status !== 'SUBMITTED' &&
      status !== 'DECLINED';

    return (supplierRowsData ?? []).map((s) => ({
      ...s,
      onEditMapping:
        s.type === 'External' && canEditSuppliers
          ? () =>
              handleEditExternalSupplierMapping({
                id: s.id,
                status: s.status,
                externalSupplier: {
                  id: s.externalSupplier?.id ?? s.id,
                  name: s.externalSupplier?.name ?? s.name,
                  email: s.externalSupplier?.email ?? s.email,
                  contactPerson: s.externalSupplier?.contactPerson ?? null,
                },
              } as ExternalInvitation)
          : undefined,
      onResendInvite: canResendFor(s.status)
        ? () =>
            resendInviteMutation.mutate({
              rfqId: id!,
              invitationId: s.id,
              type: s.type === 'Platform' ? 'platform' : 'external',
            })
        : undefined,
    }));
  }, [supplierRowsData, canEditSuppliers, isPharmacy, rfq?.status, id, resendInviteMutation, handleEditExternalSupplierMapping]);

  type SupplierDisplayRow = RfqSupplierRow & {
    onEditMapping?: () => void;
    onResendInvite?: () => void;
  };

  const totalSuppliers =
    suppliersMeta?.total ??
    (rfq?.invitations?.length ?? 0) + (rfq?.externalInvitations?.length ?? 0);

  const combinedSupplierColumns: ColumnDef<SupplierDisplayRow>[] = [
    {
      accessorKey: 'name',
      header: t('supplierName'),
      cell: ({ row }) => (
        <OrgIdentityPopover orgId={row.original.orgId} name={row.original.name}>
          <span className="text-sm font-medium text-foreground">{row.original.name}</span>
        </OrgIdentityPopover>
      ),
    },
    {
      id: 'type',
      accessorKey: 'type',
      header: t('typeLabel'),
      cell: ({ row }) => (
        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
          {row.original.type}
        </span>
      ),
    },
    {
      accessorKey: 'email',
      header: t('email'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.email ?? '\u2014'}</span>
      ),
    },
    {
      id: 'mappedCount',
      accessorKey: 'mappedCount',
      header: t('mappedItemsColumn'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.type === 'External' ? row.original.mappedCount : '\u2014'}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: t('status'),
      cell: ({ row }) => {
        const s = row.original.status;
        return (
          <StatusBadge
            variant={
              s === 'SUBMITTED' ? 'success'
              : s === 'DECLINED' ? 'destructive'
              : s === 'VIEWED' || s === 'STARTED' ? 'info'
              : 'muted'
            }
            label={s}
            dot
          />
        );
      },
    },
  ];

  const menuActions = useMemo(() => {
    if (!rfq) return [];
    const items: { label: string; onClick: () => void; destructive?: boolean }[] = [];

    const handleDecline = async () => {
      if (!id) return;
      try {
        await api.post(`/api/rfqs/${id}/decline`, {});
        refetch();
      } catch {
        // Error handling done by api layer
      }
    };

    if (isPharmacy) {
      items.push({
        label: t('viewQuotations'),
        onClick: () => router.push(ROUTES.PROCUREMENT_QUOTATIONS(rfq.id)),
      });
      if ((rfq._count?.quotations ?? 0) >= 2) {
        items.push({
          label: t('compareQuotations'),
          onClick: () => router.push(ROUTES.PROCUREMENT_QUOTATIONS_COMPARE(rfq.id)),
        });
      }
      if (canSend) {
        items.push({
          label: t('sendRfq'),
          onClick: () => sendRfqMutation.mutate(id!),
        });
      }
      if (canCloseRfq) {
        items.push({
          label: t('closeRfq'),
          onClick: () => {
            if (hasPendingAllocations) {
              setCloseErrorOpen(true);
            } else {
              setCloseConfirmOpen(true);
            }
          },
        });
      }
      if (canCancelRfq) {
        items.push({
          label: t('cancelRfq'),
          onClick: () => setCancelConfirmOpen(true),
          destructive: true,
        });
      }
      if (canReopenRfq) {
        items.push({
          label: t('reopenRfq'),
          onClick: () => reopenRfqMutation.mutate(id!),
        });
      }
      if (canEditMeta) {
        items.push({
          label: t('editDetails'),
          onClick: () => {
            if (rfq.type === 'URGENT' && rfq.status === 'DRAFT') {
              setUrgentEditOpen(true);
            } else {
              setMetaEditOpen(true);
            }
          },
        });
      }
      if (rfq?.type === 'URGENT' && (rfq._count?.quotations ?? 0) > 0) {
        items.push({
          label: t('compareSuppliers'),
          onClick: () => setCompareOpen(true),
        });
      }
    } else {
      if (canRespond && canSubmitQuotation) {
        items.push({
          label: t('submitQuotation'),
          onClick: () => {
            if (
              quotationEntitlement &&
              (!quotationEntitlement.allowed || quotationEntitlement.limitReached)
            ) {
              setSubmitPaywallOpen(true);
              return;
            }
            router.push(`${ROUTES.QUOTATIONS_NEW}?rfqId=${rfq.id}`);
          },
        });
      }
      if (canRespond) {
        items.push({
          label: t('decline'),
          onClick: handleDecline,
          destructive: true,
        });
      }
      if (myQuotation) {
        items.push({
          label: t('viewMyQuotation'),
          onClick: () => router.push(ROUTES.QUOTATION_DETAIL(myQuotation.id)),
        });
      }
      if (rfq?.canRevise && myQuotation) {
        items.push({
          label: t('sendNewQuotation') || 'Send New Quotation',
          onClick: () => {
            setReviseFromQuotation({ id: myQuotation.id, version: myQuotation.version });
          },
        });
      }
    }

    return items;
  }, [isPharmacy, rfq, canSend, canCloseRfq, canCancelRfq, canReopenRfq, canEditMeta, canRespond, canSubmitQuotation, quotationEntitlement, myQuotation, router, sendRfqMutation, reopenRfqMutation, id, refetch, hasPendingAllocations, t]);

  const showPrimarySubmitStd = !isPharmacy && canRespond && canSubmitQuotation;
  const showPrimaryDeclineStd = !isPharmacy && canRespond;

  const handlePrimarySubmitStd = () => {
    if (quotationEntitlement && (!quotationEntitlement.allowed || quotationEntitlement.limitReached)) {
      setSubmitPaywallOpen(true);
      return;
    }
    router.push(`${ROUTES.QUOTATIONS_NEW}?rfqId=${rfq!.id}`);
  };

  if (isLoading) return <RfqDetailSkeleton />;

  if (isError || !rfq) {
    return (
      <PageContainer>
        <PageHeader
          title={t('requestDetails')}
          breadcrumb={[
            { label: t('title'), href: ROUTES.PROCUREMENT },
            { label: t('requestDetails') },
          ]}
        />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ShoppingCart className="text-destructive mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('failedToLoad')}</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            {(error as Error)?.message || 'An unexpected error occurred.'}
          </p>
          <Button variant="outline" onClick={() => router.push(ROUTES.PROCUREMENT)}>
            {t('backToProcurement')}
          </Button>
        </div>
      </PageContainer>
    );
  }

  const listRoute = ROUTES.PROCUREMENT;
  const listLabel = t('title');

  if (isPharmacy && can('rfq.update') && (rfq.status === 'DRAFT' || editMode) && rfq.type !== 'URGENT') {
    return (
      <PageContainer>
        <PageHeader
          title={rfq.status === 'DRAFT' || editMode ? t('editRfq') : `RFQ ${rfq.rfqNumber}`}
          description={rfq.status === 'DRAFT' || editMode ? t('updateRequest') : undefined}
          breadcrumb={[
            { label: listLabel, href: listRoute },
            { label: rfq.status === 'DRAFT' || editMode ? t('editRfq') : ((rfq.rfqNumber && rfq.rfqNumber.length < 20) ? rfq.rfqNumber : rfq.title) },
          ]}
          backHref={listRoute}
        />
        <RfqWizard rfqId={id} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={rfq.title || rfq.rfqNumber}
        backHref={listRoute}
        breadcrumb={[
          { label: listLabel, href: listRoute },
          { label: (rfq.rfqNumber && rfq.rfqNumber.length < 20) ? rfq.rfqNumber : rfq.title },
        ]}
        actions={
          <div className="flex items-center gap-2">
            {showPrimarySubmitStd && (
              <Button size="sm" onClick={handlePrimarySubmitStd}>
                {t('submitQuotation')}
              </Button>
            )}
            {showPrimaryDeclineStd && !showPrimarySubmitStd && (
              <Button variant="outline" size="sm" onClick={async () => { try { await api.post(`/api/rfqs/${id}/decline`, {}); refetch(); } catch {} }}>
                {t('decline')}
              </Button>
            )}
            {showPrimaryDeclineStd && showPrimarySubmitStd && (
              <Button variant="outline" size="sm" onClick={async () => { try { await api.post(`/api/rfqs/${id}/decline`, {}); refetch(); } catch {} }}>
                {t('decline')}
              </Button>
            )}
            {menuActions.length > 0 ? <ActionMenuCell actions={menuActions} /> : null}
          </div>
        }
      />

      <div className="space-y-6">
        <Card>
          <CardHeader
            title={t('requestDetails')}
            action={
              <StatusBadge
                variant={RFQ_STATUS_VARIANTS[status] ?? 'muted'}
                label={(() => {
                  const keyMap: Record<string, string> = {
                    DRAFT: 'rfqStatusDraft',
                    SENT: 'rfqStatusSent',
                    IN_REVIEW: 'rfqStatusInReview',
                    CLOSED: 'rfqStatusClosed',
                    CANCELLED: 'rfqStatusCancelled',
                  };
                  const k = keyMap[status];
                  if (k) { const tr = t(k); if (tr !== k) return tr; }
                  return RFQ_STATUS_LABELS[status as keyof typeof RFQ_STATUS_LABELS] ?? status;
                })()}
                dot
              />
            }
          />
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('rfqNumber')}
                </span>
                <p className="text-sm text-foreground mt-0.5 font-mono">{rfq.rfqNumber}</p>
              </div>
              {isPharmacy && rfq.createdBy && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t('createdBy')}
                  </span>
                  <p className="text-sm text-foreground mt-0.5">
                    {`${rfq.createdBy.firstName} ${rfq.createdBy.lastName}`}
                  </p>
                </div>
              )}
              {!isPharmacy && rfq.organization && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t('pharmacy')}
                  </span>
                  <p className="text-sm text-foreground mt-0.5">
                    <OrgIdentityPopover
                      orgId={rfq.organization.id}
                      name={rfq.organization.name}
                    >
                      <span>{rfq.organization.name}</span>
                    </OrgIdentityPopover>
                  </p>
                </div>
              )}
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('responseDeadline')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {rfq.deadline ? new Date(rfq.deadline).toLocaleDateString() : '\u2014'}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('requiredDeliveryDate')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {rfq.requiredDeliveryDate ? new Date(rfq.requiredDeliveryDate).toLocaleDateString() : '\u2014'}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('sentAt')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {rfq.sentAt ? new Date(rfq.sentAt).toLocaleDateString() : '\u2014'}
                </p>
              </div>
              {isPharmacy && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t('quotesReceived')}
                  </span>
                  <p className="text-sm text-foreground mt-0.5">
                    {rfq._count?.quotations ?? 0}
                  </p>
                </div>
              )}
            </div>
            {rfq.description && (
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('description')}
                </span>
                <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">
                  {rfq.description}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {isPharmacy && ((rfq as unknown as Record<string, unknown>).paywall as Record<string, { blocked?: boolean }> | undefined)?.quotation?.blocked && (
          <PaywallTeaserCard
            feature="quotation"
            intent="detail"
            resourceId={rfq.id}
            title={t('paywallQuotationsTitle')}
            description={t('paywallQuotationsDesc')}
          />
        )}

        <SectionTable card
          title={t('lineItems')}
          count={itemsMeta?.total ?? rfq._count?.items ?? rfq.items.length}
          columns={rfqItemColumns}
          data={itemRows ?? []}
          isLoading={itemsLoading}
          meta={{ t }}
          manualPagination
          pageCount={itemsMeta?.totalPages}
          manualSorting
          sorting={itemsSort}
          onSortingChange={(s) => { setItemsSort(s); setItemsPage(1); }}
          mobileView="cards"
          mobileColumns={['productName', 'quantity', 'specifications', 'notes']}
          hasActiveFilters={Boolean(itemsSearch)}
          onClearFilters={() => { setItemsSearch(''); setItemsPage(1); }}
          emptyState={
            <EmptyState icon={ShoppingCart} title={t('noItemsAddedYet')} description={t('noItemsDesc')} />
          }
          headerAction={
            <SearchInput
              placeholder={t('searchLineItemsPlaceholder')}
              value={itemsSearch}
              onChange={(v) => { setItemsSearch(v); setItemsPage(1); }}
              className="flex-1 min-w-0 sm:w-64 sm:flex-none"
            />
          }
          footer={
            <div className="px-4 sm:px-6 pb-4">
              <Pagination
                currentPage={itemsPage}
                totalPages={itemsMeta?.totalPages ?? 1}
                pageSize={itemsLimit}
                totalItems={itemsMeta?.total ?? rfq._count?.items ?? rfq.items?.length ?? 0}
                onPageChange={setItemsPage}
                onPageSizeChange={(size) => { setItemsLimit(size); setItemsPage(1); }}
                pageSizeOptions={[1, 10, 20, 50]}
              />
            </div>
          }
        />

        {isPharmacy &&
          (canAddSuppliers ||
            totalSuppliers > 0 ||
            Boolean(suppliersSearch) ||
            Boolean(suppliersStatus)) && (
          <SectionTable card
            title={t('invitedSuppliers')}
            count={totalSuppliers}
            columns={combinedSupplierColumns}
            data={supplierRows}
            isLoading={suppliersLoading}
            manualPagination
            pageCount={suppliersMeta?.totalPages}
            manualSorting
            sorting={suppliersSort}
            onSortingChange={(s) => { setSuppliersSort(s); setSuppliersPage(1); }}
            getRowActions={(row) => {
              const actions: ContextMenuItem[] = [];
              if (row.onEditMapping && can('rfq.update')) {
                actions.push({ label: t('editMapping'), onClick: () => row.onEditMapping?.() });
              }
              if (row.onResendInvite && can('rfq.update')) {
                actions.push({ label: t('resendInvite'), onClick: () => row.onResendInvite?.() });
              }
              return actions;
            }}
            mobileView="cards"
            mobileColumns={['name', 'status', 'type', 'email']}
            hasActiveFilters={Boolean(suppliersSearch || suppliersStatus)}
            onClearFilters={() => { setSuppliersSearch(''); setSuppliersStatus(''); setSuppliersStatusDraft(''); setSuppliersPage(1); }}
            filterOpen={suppliersFilterOpen}
            onFilterOpenChange={setSuppliersFilterOpen}
            filterActiveCount={suppliersStatus ? 1 : 0}
            filterPanel={
              <FilterPopover
                onApply={() => { setSuppliersStatus(suppliersStatusDraft); setSuppliersPage(1); setSuppliersFilterOpen(false); }}
                onReset={() => { setSuppliersStatus(''); setSuppliersStatusDraft(''); setSuppliersPage(1); setSuppliersFilterOpen(false); }}
              >
                <FilterSelectField
                  label={tFilters('status')}
                  value={suppliersStatusDraft}
                  onChange={setSuppliersStatusDraft}
                  options={SUPPLIER_STATUS_OPTIONS}
                  placeholder={tFilters('allStatuses')}
                />
              </FilterPopover>
            }
            emptyState={
              <EmptyState icon={ShoppingCart} title={t('noInvitedSuppliers')} description={t('noInvitedSuppliersDesc')} />
            }
            headerAction={
              <div className="flex w-full items-center gap-2 sm:w-auto">
                {(totalSuppliers > 0 || Boolean(suppliersSearch) || Boolean(suppliersStatus)) && (
                  <SearchInput
                    placeholder={t('searchSuppliersPlaceholder')}
                    value={suppliersSearch}
                    onChange={(v) => { setSuppliersSearch(v); setSuppliersPage(1); }}
                    className="flex-1 min-w-0 sm:w-64 sm:flex-none"
                  />
                )}
                {canAddSuppliers && (
                  <Button type="button" variant="outline" size="sm"
                    leftIcon={<UserPlus size={14} />}
                    onClick={() => setAddSuppliersOpen(true)}
                    className="shrink-0"
                  >
                    {t('inviteSupplier')}
                  </Button>
                )}
              </div>
            }
            footer={
              <div className="px-4 sm:px-6 pb-4">
                <Pagination
                  currentPage={suppliersPage}
                  totalPages={suppliersMeta?.totalPages ?? 1}
                  pageSize={suppliersLimit}
                  totalItems={totalSuppliers}
                  onPageChange={setSuppliersPage}
                  onPageSizeChange={(size) => { setSuppliersLimit(size); setSuppliersPage(1); }}
                  pageSizeOptions={[1, 10, 20, 50]}
                />
              </div>
            }
          />
        )}
      </div>

      {editingExternalSupplier && rfq && (
        <CatalogMappingSheet
          isOpen={!!editingExternalSupplier}
          onClose={() => {
            setEditingExternalSupplier(null);
            setExistingMapping(undefined);
          }}
          rfqItems={rfq.items}
          onConfirm={handleSaveMapping}
          supplier={editingExternalSupplier}
          existingMapping={existingMapping}
        />
      )}

      {addSuppliersOpen && rfq && (
        <AddRfqSuppliersSheet onClose={() => setAddSuppliersOpen(false)} rfq={rfq} />
      )}

      {isPharmacy && rfq && metaEditOpen && (
        <RfqMetaEditSheet
          rfq={rfq}
          onClose={() => setMetaEditOpen(false)}
        />
      )}

      {isPharmacy && rfq && urgentEditOpen && (
        <UrgentOrderSheet
          rfqId={rfq.id}
          onClose={() => {
            setUrgentEditOpen(false);
            refetch();
          }}
        />
      )}

      <PaywallModal
        isOpen={submitPaywallOpen}
        onClose={() => setSubmitPaywallOpen(false)}
        feature="quotation"
        intent="create"
      />

      {reviseFromQuotation && rfq && (
        <UrgentQuotationSheet
          rfq={rfq}
          reviseFrom={reviseFromQuotation}
          onClose={() => setReviseFromQuotation(null)}
        />
      )}

      {compareOpen && rfq && (
        <UrgentComparisonSheet
          rfqId={rfq.id}
          rfqNumber={rfq.rfqNumber}
          rfqTitle={rfq.title ?? ''}
          onClose={() => setCompareOpen(false)}
          onPlaceOrder={(allocs) => {
            setCompareOpen(false);
            setQuotationsListInitialAllocations(allocs);
            setViewingQuotationsListRfqId(rfq.id);
          }}
        />
      )}

      {viewingQuotationsListRfqId && (
        <UrgentQuotationsListSheet
          rfqId={viewingQuotationsListRfqId}
          onClose={() => {
            setViewingQuotationsListRfqId(null);
            setQuotationsListInitialAllocations(undefined);
          }}
          onCompare={() => setCompareOpen(true)}
          initialAllocations={quotationsListInitialAllocations}
        />
      )}

      <ConfirmDialog
        isOpen={closeErrorOpen}
        onClose={() => setCloseErrorOpen(false)}
        onConfirm={() => setCloseErrorOpen(false)}
        title={t('cannotCloseRfqTitle')}
        message={t('cannotCloseRfqMessage')}
        confirmLabel={t('common.ok') ?? 'OK'}
        hideCancel
        variant="danger"
      />

      <ConfirmDialog
        isOpen={closeConfirmOpen}
        onClose={() => setCloseConfirmOpen(false)}
        onConfirm={() => {
          setCloseConfirmOpen(false);
          closeRfqMutation.mutate(id!);
        }}
        title={t('closeRfqTitle')}
        message={t('closeRfqConfirmMessage')}
        confirmLabel={t('closeRfq')}
        variant="warning"
        isLoading={closeRfqMutation.isPending}
      />

      <ConfirmDialog
        isOpen={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        onConfirm={() => {
          setCancelConfirmOpen(false);
          cancelRfqMutation.mutate(id!);
        }}
        title={t('cancelRfqTitle')}
        message={t('cancelRfqConfirmMessage')}
        confirmLabel={t('cancelRfq')}
        variant="danger"
        isLoading={cancelRfqMutation.isPending}
      />
    </PageContainer>
  );
}

export default RfqDetailPage;
