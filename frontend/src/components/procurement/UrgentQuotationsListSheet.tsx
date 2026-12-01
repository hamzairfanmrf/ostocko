'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { FormSheet, Button } from '@/components/shared';
import { Card, CardContent } from '@/components/shared/Card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import { InlineNotice } from '@/components/shared/InlineNotice';
import { AcceptQtyWidget } from '@/components/procurement/AcceptQtyWidget';
import {
  useUrgentWinners,
  UrgentQuotationBadgesRow,
  type WinnerIds,
} from '@/components/procurement/UrgentQuotationBadges';
import { ROUTES } from '@/constants/routes';
import { useRfq } from '@/hooks/useRFQs';
import { useRfqQuotations } from '@/hooks/useQuotations';
import { useRfqAcceptedQuotations, useAcceptQuotations } from '@/hooks/useAcceptQuotations';
import { calculateEffectivePricing } from '@/lib/pricing';
import { formatCurrency } from '@/lib/utils';
import {
  type Quotation,
  type QuotationItem,
  type RfqItem,
  type AwardAllocation,
} from '@/types/rfq';
import { useAuth } from '@/lib/auth';
import { usePermission } from '@/hooks/usePermission';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';

interface UrgentQuotationsListSheetProps {
  rfqId: string;
  onClose: () => void;
  onCompare?: () => void;
  initialAllocations?: Record<string, number>;
  initialExpandedId?: string;
}

const ACCEPTABLE_STATUSES = ['SENT', 'IN_REVIEW'];

function UrgentQuotationItemView({
  item,
  rfqItem,
  isAcceptable,
  isRfqClosed,
  acceptAllocation,
  onAcceptChange,
  currency,
  initialValue,
  tProcurement,
  tUrgent,
}: {
  item: QuotationItem;
  rfqItem: RfqItem;
  isAcceptable: boolean;
  isRfqClosed: boolean;
  acceptAllocation: AwardAllocation | undefined;
  onAcceptChange: (quotationItemId: string, qty: string) => void;
  currency: string;
  initialValue?: string;
  tProcurement: ReturnType<typeof useTranslations>;
  tUrgent: ReturnType<typeof useTranslations>;
}) {
  const tq = useTranslations('quotations');
  const qtyOrdered = rfqItem.quantity;
  const pricing = calculateEffectivePricing({
    unitPrice: item.unitPrice ?? 0,
    discountPercent: item.discountPercent ?? 0,
    promoQuantity: item.promoQuantity ?? 0,
    freeUnits: item.freeUnits ?? 0,
    orderedQty: qtyOrdered,
  });

  const net = (item.unitPrice ?? 0) * qtyOrdered;
  const awardedQty = acceptAllocation?.awardedQuantity ?? 0;

  return (
    <div className="border-y border-border overflow-hidden first:border-t-0 last:border-b-0">
      <div className="px-4 sm:px-6 py-3 bg-muted/10 border-b border-border">
        <h4 className="text-sm sm:text-base font-semibold text-foreground leading-snug break-words">{rfqItem.productName}</h4>
        <div className="text-xs sm:text-sm text-muted-foreground mt-0.5 flex items-center gap-3">
          <span>{tProcurement('requested')}: <span className="font-medium text-foreground">{qtyOrdered}</span></span>
          {awardedQty > 0 && (
            <>
              <span className="text-border">|</span>
              <span>{tUrgent('remaining')}: <span className="font-medium text-foreground">{Math.max(0, qtyOrdered - awardedQty)}</span></span>
            </>
          )}
        </div>
      </div>

      <div className="px-4 sm:px-6 py-4 grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4 text-sm bg-card border-b border-border">
        <div>
          <div className="text-muted-foreground text-xs font-medium mb-1 uppercase tracking-wide">{tUrgent('unitPrice')}</div>
          <div className="font-medium text-foreground text-sm">{formatCurrency(item.unitPrice ?? 0, currency)}</div>
        </div>
        <div>
          <div className="text-muted-foreground text-xs font-medium mb-1 uppercase tracking-wide">{tUrgent('discount')}</div>
          <div className="font-medium text-foreground text-sm">{item.discountPercent ? `${item.discountPercent}%` : '—'}</div>
        </div>
        <div>
          <div className="text-muted-foreground text-xs font-medium mb-1 uppercase tracking-wide">{tUrgent('freeUnits')}</div>
          <div className="font-medium text-foreground text-sm">
            {item.promoQuantity && item.freeUnits ? (
              <div className="leading-tight">
                <div className="text-muted-foreground text-xs font-normal">{tq('buy')} {item.promoQuantity}</div>
                <div>+{item.freeUnits}</div>
              </div>
            ) : item.freeUnits ? (
              `+${item.freeUnits} ${tq('free')}`
            ) : '—'}
          </div>
        </div>
        <div>
          <div className="text-muted-foreground text-xs font-medium mb-1 uppercase tracking-wide">{tUrgent('effPrice')}</div>
          <div className="font-medium text-foreground text-sm">{formatCurrency(pricing.effectiveUnitCost, currency)}</div>
        </div>
        <div>
          <div className="text-muted-foreground text-xs font-medium mb-1 uppercase tracking-wide">{tUrgent('expiryDate')}</div>
          <div className="font-medium text-foreground text-sm">{item.expiryDate ? new Date(item.expiryDate).toLocaleDateString() : '—'}</div>
        </div>
      </div>

      {/* Bottom summary row: totals on left, accept qty widget on right */}
      <div className="px-4 sm:px-6 py-3 bg-muted/20 flex flex-col gap-3 sm:flex-row sm:items-center">
        {/* Totals */}
        <div className="flex-1 flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-xs">{tUrgent('netTotal')}:</span>
            <span className="font-medium text-foreground text-xs">{formatCurrency(net, currency)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-xs">{tUrgent('overallTotal')}:</span>
            <span className="font-semibold text-primary text-xs">{formatCurrency(pricing.effectiveTotal, currency)}</span>
          </div>
        </div>

        {/* Accept Qty / Awarded */}
        {isAcceptable && !isRfqClosed ? (
          <div className="flex flex-col gap-2 items-start sm:items-end">
            {/* Only show the widget if there's still remaining qty to award */}
            {awardedQty < qtyOrdered && (
              <div className="flex flex-col gap-1 w-full sm:w-auto">
                {awardedQty > 0 && (
                  <p className="text-[10px] text-muted-foreground text-right uppercase tracking-wide font-medium">
                    {tUrgent('alreadyAwarded')}: <span className="font-semibold text-foreground normal-case">{awardedQty} {tUrgent('units')}</span>
                  </p>
                )}
                <AcceptQtyWidget
                  key={`widget-${item.id}-${awardedQty}`}
                  itemId={item.id}
                  max={qtyOrdered - awardedQty}
                  initialValue={initialValue}
                  effectiveUnitCost={pricing.effectiveUnitCost}
                  currency={currency}
                  onCommit={onAcceptChange}
                />
              </div>
            )}
            {awardedQty >= qtyOrdered && (
              <span className="text-xs text-muted-foreground italic">{tProcurement('fullyAwarded')}</span>
            )}
          </div>
        ) : awardedQty > 0 ? (
          <div className="text-xs text-muted-foreground">
            {tUrgent('alreadyAwarded')}: <span className="font-medium text-foreground">{awardedQty} / {qtyOrdered}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CollapsibleQuotationCard({
  quotation,
  rfqItemMap,
  acceptMap,
  isAcceptable,
  isRfqClosed,
  handleAcceptChange,
  urgentWinners,
  currency,
  initialAllocations,
  tProcurement,
  tUrgent,
  router,
  onClose,
}: {
  quotation: Quotation;
  rfqItemMap: Map<string, RfqItem>;
  acceptMap: Map<string, AwardAllocation>;
  isAcceptable: boolean;
  isRfqClosed: boolean;
  handleAcceptChange: (itemId: string, qty: string) => void;
  urgentWinners: WinnerIds;
  currency: string;
  initialAllocations: Record<string, number>;
  tProcurement: ReturnType<typeof useTranslations>;
  tUrgent: ReturnType<typeof useTranslations>;
  router: ReturnType<typeof useRouter>;
  onClose: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  const supplierName = quotation.organization?.name ?? quotation.externalSupplier?.name ?? '—';
  const supplierEmail = quotation.organization?.email ?? quotation.externalSupplier?.email ?? '';
  const supplierOrExternalId = quotation.externalSupplier?.id;

  return (
    <Card className="border border-border shadow-sm mb-4 overflow-hidden p-0">
      <div 
        className={`flex items-start gap-2 px-4 py-3 sm:px-6 sm:py-4 sm:items-center sm:justify-between cursor-pointer hover:bg-muted/30 transition-colors ${!collapsed ? 'border-b border-border' : ''}`}
        onClick={() => setCollapsed(!collapsed)}
      >
        <ChevronDown
          size={18}
          className={`shrink-0 mt-1 sm:mt-0 text-muted-foreground transition-transform duration-200 ${collapsed ? '-rotate-90' : ''}`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <div className="shrink-0">
              <OrgAvatar
                name={supplierName}
                logoUrl={quotation.organization?.logoUrl}
                size={32}
              />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-foreground truncate max-w-full">
                {quotation.organization?.id ? (
                  <OrgIdentityPopover
                    orgId={quotation.organization.id}
                    name={quotation.organization.name}
                  >
                    <span className="truncate hover:underline" onClick={(e) => e.stopPropagation()}>
                      {supplierName}
                    </span>
                  </OrgIdentityPopover>
                ) : supplierOrExternalId ? (
                  <button
                    type="button"
                    className="hover:underline underline-offset-2 text-left truncate"
                    onClick={(e) => { e.stopPropagation(); router.push(ROUTES.SUPPLIER_DETAIL(supplierOrExternalId)); }}
                  >
                    {supplierName}
                  </button>
                ) : (
                  <span className="truncate">{supplierName}</span>
                )}
              </h3>
              {supplierEmail && (
                <p className="text-[11px] sm:text-sm text-muted-foreground truncate mt-0.5">
                  {supplierEmail}
                </p>
              )}
            </div>
          </div>
          {quotation.submittedAt && (
            <p className="text-[10px] sm:text-xs text-muted-foreground shrink-0 mt-1 ml-11">
              {new Date(quotation.submittedAt).toLocaleDateString()}
            </p>
          )}
          {urgentWinners && (
            <div className="mt-1.5 ml-11">
              <UrgentQuotationBadgesRow
                quotationId={quotation.id}
                winners={urgentWinners}
              />
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              router.push(ROUTES.QUOTATION_DETAIL(quotation.id));
            }}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <CardContent className="p-0 sm:p-0">
            <div className="flex flex-col">
              {quotation.items?.map((item: QuotationItem) => {
                const rfqItem = rfqItemMap.get(item.rfqItemId);
                if (!rfqItem) return null;
                return (
                  <UrgentQuotationItemView
                    key={item.id}
                    item={item}
                    rfqItem={rfqItem}
                    isAcceptable={isAcceptable ?? false}
                    isRfqClosed={isRfqClosed ?? false}
                    acceptAllocation={acceptMap.get(`${quotation.id}-${rfqItem.id}`)}
                    onAcceptChange={handleAcceptChange}
                    currency={currency}
                    initialValue={initialAllocations[item.id] ? String(initialAllocations[item.id]) : undefined}
                    tProcurement={tProcurement}
                    tUrgent={tUrgent}
                  />
                );
              })}
            </div>
          </CardContent>
        </>
      )}
    </Card>
  );
}


export function UrgentQuotationsListSheet({ rfqId, onClose, onCompare, initialAllocations }: UrgentQuotationsListSheetProps) {
  const router = useRouter();
  const tProcurement = useTranslations('procurement');
  const tUrgent = useTranslations('urgent');
  const { user } = useAuth();
  const isPharmacy = user?.organization?.type === 'PHARMACY';
  const canAward = usePermission('award.create');
  const { preferredCurrency } = useCurrencyContext();

  const { data: rfq, isLoading: rfqLoading } = useRfq(rfqId);
  const {
    data: quotationsResult,
    isLoading: quotationsLoading,
  } = useRfqQuotations(rfqId, {
    page: 1,
    limit: 50,
    sortBy: 'createdAt',
    order: 'desc',
  });
  const quotationRows = quotationsResult?.data ?? [];

  const urgentWinners = useUrgentWinners(quotationRows);
  const { data: acceptedAllocations } = useRfqAcceptedQuotations(rfqId);
  const acceptQuotationsMutation = useAcceptQuotations();

  const isRfqClosed = rfq?.status === 'CLOSED' || rfq?.status === 'FINALIZED';
  const isAcceptable = isPharmacy && canAward && rfq && ACCEPTABLE_STATUSES.includes(rfq.status);

  const acceptMap = useMemo(() => {
    if (!acceptedAllocations) return new Map<string, AwardAllocation>();
    const map = new Map<string, AwardAllocation>();
    for (const a of acceptedAllocations) {
      map.set(`${a.quotation.id}-${a.rfqItem.id}`, a);
    }
    return map;
  }, [acceptedAllocations]);

  const rfqItemMap = useMemo(() => {
    const map = new Map<string, RfqItem>();
    if (!rfq?.items) return map;
    for (const item of rfq.items) {
      map.set(item.id, item);
    }
    return map;
  }, [rfq]);

  const [localAllocations, setLocalAllocations] = useState<Record<string, number>>(initialAllocations ?? {});

  const handleAcceptChange = (quotationItemId: string, quantityStr: string) => {
    const quantity = parseInt(quantityStr, 10);
    setLocalAllocations((prev) => ({
      ...prev,
      [quotationItemId]: isNaN(quantity) ? 0 : quantity,
    }));
  };

  const isLoading = rfqLoading || quotationsLoading;

  return (
    <FormSheet
      title={tProcurement('viewQuotations')}
      onClose={onClose}
      onSubmit={() => {
        const allocationsPayload = Object.entries(localAllocations)
          .filter(([_, qty]) => qty > 0)
          .map(([quotationItemId, awardedQuantity]) => ({
            quotationItemId,
            awardedQuantity,
          }));

        if (allocationsPayload.length > 0) {
          acceptQuotationsMutation.mutate({
            rfqId,
            data: { allocations: allocationsPayload },
          }, {
            onSuccess: () => {
              setLocalAllocations({});
            }
          });
        }
      }}
      isSubmitting={acceptQuotationsMutation.isPending}
      submitDisabled={Object.values(localAllocations).filter((qty) => qty > 0).length === 0}
      submitLabel={tProcurement('awardQuotations')}
      width="w-[700px]"
      contentClassName="px-6 py-6 space-y-6 flex flex-col overscroll-contain"
    >
      {isLoading ? (
        <div className="flex justify-center p-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : quotationRows.length === 0 ? (
        <div className="p-8 text-center text-muted-foreground">
          {tProcurement('noQuotations')}
        </div>
      ) : (
        <div className="space-y-6">
          {quotationRows.length >= 2 && onCompare && (
            <InlineNotice
              variant="info"
              title={tProcurement('cannotDecideTitle')}
              message={tProcurement('cannotDecideMessage')}
              className="-mx-6 -mt-6 mb-6 border-b border-border"
              action={
                <Button variant="outline" size="sm" onClick={() => { onClose(); onCompare(); }}>
                  {tProcurement('compareQuotations')}
                </Button>
              }
            />
          )}

          {[...quotationRows]
            .sort((a, b) => {
              const aRec = urgentWinners.recommended === a.id ? -1 : 0;
              const bRec = urgentWinners.recommended === b.id ? -1 : 0;
              return aRec - bRec;
            })
            .map((quotation) => (
              <CollapsibleQuotationCard
                key={quotation.id}
                quotation={quotation}
                rfqItemMap={rfqItemMap}
                acceptMap={acceptMap}
                isAcceptable={isAcceptable ?? false}
                isRfqClosed={isRfqClosed ?? false}
                handleAcceptChange={handleAcceptChange}
                urgentWinners={urgentWinners}
                currency={rfq?.organization?.currency || preferredCurrency}
                initialAllocations={initialAllocations ?? {}}
                tProcurement={tProcurement}
                tUrgent={tUrgent}
                router={router}
                onClose={onClose}
              />
            ))}
        </div>
      )}
    </FormSheet>
  );
}
