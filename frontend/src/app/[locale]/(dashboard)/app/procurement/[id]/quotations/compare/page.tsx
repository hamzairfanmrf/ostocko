'use client';

import { useMemo, useState, useRef, useCallback, useEffect, memo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ScrollText, CheckCircle2, CheckCircle, XCircle, Info, ChevronDown, ChevronRight, X, TrendingUp, Play } from 'lucide-react';
// ComparisonSupplierOffer has no logoUrl — use initials avatar until DTO extended
import { useTranslations, useLocale } from 'next-intl';
import { toast } from '@/lib/toast';
import { useContextMenu, ContextMenuContent } from '@/components/shared/ContextMenu';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardHeader } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { QuotationsListSkeleton } from '@/components/shared/skeletons';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { InlineNotice } from '@/components/shared/InlineNotice';
import { DataTable } from '@/components/shared/DataTable';
import { SearchableSelect } from '@/components/shared/SearchableSelect';
import { FormCheckbox } from '@/components/shared/FormCheckbox';
import { ROUTES } from '@/constants/routes';
import { useRfq } from '@/hooks/useRFQs';
import { useAcceptQuotations } from '@/hooks/useAcceptQuotations';
import { useComparisonInfinite } from '@/hooks/useComparison';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import type { PriorityFactor } from '@/types/comparison';
import { FACTOR_PRIORITY, RECOMMENDED_FACTORS } from '@/types/comparison';
import type { ComparisonProduct, ComparisonResponse, ComparisonRecommendation, SuggestedAllocation } from '@/types/comparison';
import { RecommendationSummary } from '@/components/quotations/RecommendationSummary';
import { AdvisorPanel } from '@/components/quotations/AdvisorPanel';
import type { AcceptQuotationInput } from '@/types/rfq';
import { formatCurrency } from '@/lib/utils';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';

function formatDays(days: number, tc?: (key: string, values?: Record<string, string | number | Date>) => string): string {
  if (tc) return days === 1 ? tc('formatDay') : tc('formatDays', { days });
  return days === 1 ? '1 Day' : `${days} Days`;
}

function getExpiryStatus(dateStr: string, locale: string): { label: string; color: string; dot: string } {
  const now = new Date();
  const expiry = new Date(dateStr);
  const monthsRemaining = (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
  const formatted = expiry.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
  if (monthsRemaining < 6) return { label: formatted, color: 'text-destructive', dot: 'bg-destructive' };
  if (monthsRemaining < 12) return { label: formatted, color: 'text-warning', dot: 'bg-warning' };
  return { label: formatted, color: 'text-success', dot: 'bg-success' };
}

function useDragScroll(ref: React.RefObject<HTMLDivElement | null>) {
  const isDragging = useRef(false);
  const startX = useRef(0);
  const scrollLeft = useRef(0);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (!ref.current) return;
    isDragging.current = true;
    startX.current = e.pageX - ref.current.offsetLeft;
    scrollLeft.current = ref.current.scrollLeft;
    ref.current.style.cursor = 'grabbing';
    ref.current.style.userSelect = 'none';
  }, [ref]);

  const onMouseUp = useCallback(() => {
    if (!isDragging.current || !ref.current) return;
    isDragging.current = false;
    ref.current.style.cursor = 'grab';
    ref.current.style.userSelect = '';
  }, [ref]);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging.current || !ref.current) return;
    e.preventDefault();
    const x = e.pageX - ref.current.offsetLeft;
    const walk = (x - startX.current) * 1.5;
    ref.current.scrollLeft = scrollLeft.current - walk;
  }, [ref]);

  return { onMouseDown, onMouseUp, onMouseMove };
}

function QuotationComparisonPage() {
  const params = useParams();
  const router = useRouter();
  const locale = useLocale();
  const { can } = useAuth();
  const t = useTranslations('procurement');
  const tc = useTranslations('comparison');
  const tq = useTranslations('quotations');
  const { preferredCurrency } = useCurrencyContext();
  const id = params?.id as string | undefined;

  const scrollRef = useRef<HTMLDivElement>(null);
  const dragHandlers = useDragScroll(scrollRef);

  const [priorityFactors, setPriorityFactors] = useState<Set<PriorityFactor>>(new Set(RECOMMENDED_FACTORS));
  const factorLabels = useMemo(() => ({
    price: tc('factorPrice'),
    availability: tc('factorAvailability'),
    expiry: tc('factorExpiry'),
    discount: tc('factorDiscount'),
    freeQty: tc('factorFreeQty'),
    moq: tc('factorMoq'),
  } as Record<PriorityFactor, string>), [tc]);
  const [showAvailableOnly, setShowAvailableOnly] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [awardModal, setAwardModal] = useState<{ open: boolean; loading?: boolean; supplierId?: string; rfqItemId?: string }>({ open: false });
  const [modalProducts, setModalProducts] = useState<ComparisonProduct[] | null>(null);
  const modalProductsRef = useRef<ComparisonProduct[]>([]);
  const [modalRecommendations, setModalRecommendations] = useState<Map<string, ComparisonRecommendation> | null>(null);
  const modalRecommendationsRef = useRef<Map<string, ComparisonRecommendation>>(new Map());

  const ctxMenu = useContextMenu();
  const [menuRow, setMenuRow] = useState<{ supplierId: string; supplierName: string; quotationId: string; rfqItemId: string } | null>(null);

  const acceptMutation = useAcceptQuotations(tq);

  const { data: entitlementCheck } = useEntitlementCheck('rfq');
  const [paywallOpen, setPaywallOpen] = useState(false);

  const openAwardModal = useCallback(
    (options: { supplierId?: string; rfqItemId?: string } = {}) => {
      if (entitlementCheck && (!entitlementCheck.allowed || entitlementCheck.limitReached)) {
        setPaywallOpen(true);
        return;
      }
      setAwardModal({ open: true, supplierId: options.supplierId, rfqItemId: options.rfqItemId });
    },
    [entitlementCheck],
  );

  const factorValues = useMemo(() => {
    const active = FACTOR_PRIORITY.filter((f) => priorityFactors.has(f));
    const isExactlyRecommended =
      priorityFactors.size === RECOMMENDED_FACTORS.length &&
      RECOMMENDED_FACTORS.every((f) => priorityFactors.has(f));
    return isExactlyRecommended ? ['recommended'] : active;
  }, [priorityFactors]);

  const handleFactorsChange = useCallback((values: string | string[]) => {
    const arr = Array.isArray(values) ? values : [values];
    if (arr.includes('recommended')) {
      setPriorityFactors(new Set(RECOMMENDED_FACTORS));
    } else {
      const factors = arr.filter((v): v is PriorityFactor =>
        FACTOR_PRIORITY.includes(v as PriorityFactor),
      );
      setPriorityFactors(factors.length > 0 ? new Set(factors) : new Set(RECOMMENDED_FACTORS));
    }
  }, []);

  const toggleGroup = (rfqItemId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(rfqItemId)) next.delete(rfqItemId);
      else next.add(rfqItemId);
      return next;
    });
  };

  const { data: rfq, isLoading: rfqLoading, isError: rfqError } = useRfq(id);

  const activeFactors = useMemo(() => FACTOR_PRIORITY.filter((f) => priorityFactors.has(f)), [priorityFactors]);

  const {
    data: comparisonPages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: comparisonLoading,
    isError: comparisonError,
  } = useComparisonInfinite(id, activeFactors, 5);

  const allProducts = useMemo(
    () => comparisonPages?.pages.flatMap((p) => p.products) ?? [],
    [comparisonPages],
  );

  // Per-product recommendations and tags come from the backend (computed
  // against the actual quoted values) — see comparison-query.service. This map
  // is only a convenience for the award modal preselect.
  const recommendations = useMemo(() => {
    const map = new Map<string, ComparisonRecommendation>();
    for (const p of allProducts) {
      if (p.recommendation) map.set(p.rfqItemId, p.recommendation);
    }
    return map;
  }, [allProducts]);

  const meta = comparisonPages?.pages[0]?.meta ?? { totalProducts: 0, totalSuppliers: 0, bestPriceCount: 0, bestAvailabilityCount: 0, bestExpiryCount: 0, bestDiscountCount: 0, bestFreeQtyCount: 0 };

  const totalRemaining = useMemo(
    () => allProducts.reduce((acc, p) => acc + ((p.remainingQuantity ?? p.quantity) || 0), 0),
    [allProducts],
  );
  const fullyOrdered = allProducts.length > 0 && totalRemaining <= 0;
  const hasQuotes = allProducts.some((p) => p.suppliers.length > 0);

  const kpis = useMemo(() => {
    const supplierSet = new Set<string>();
    let totalQuotationValue = 0;
    let totalSavings = 0;
    let fullyAvailableCount = 0;

    for (const p of allProducts) {
      if (p.suppliers.length === 0) continue;
      p.suppliers.forEach((s) => supplierSet.add(s.supplierId));

      const sorted = [...p.suppliers]
        .filter((s) => s.availability !== 'UNAVAILABLE')
        .sort((a, b) => a.effectiveTotal - b.effectiveTotal);
      if (sorted.length === 0) continue;

      const best = sorted[0];
      const worst = sorted[sorted.length - 1];
      totalQuotationValue += best.effectiveTotal;
      totalSavings += worst.effectiveTotal - best.effectiveTotal;

      if (sorted.some((s) => s.availability === 'FULL')) fullyAvailableCount++;
    }

    return {
      uniqueSuppliers: supplierSet.size,
      totalQuotationValue,
      totalSavings,
      availabilityRate: allProducts.length > 0 ? fullyAvailableCount / allProducts.length : 0,
    };
  }, [allProducts]);

  const observerRef = useRef<IntersectionObserver | null>(null);
  const sentinelCallback = useCallback(
    (node: HTMLDivElement | null) => {
      if (observerRef.current) observerRef.current.disconnect();
      if (!node) return;
      observerRef.current = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
          }
        },
        { rootMargin: '200px' },
      );
      observerRef.current.observe(node);
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage],
  );

  const visibleProducts = useMemo(() => {
    let products = allProducts;
    if (showAvailableOnly) {
      products = products
        .map((p) => ({
          ...p,
          suppliers: p.suppliers.filter((s) => s.availability !== 'UNAVAILABLE'),
        }))
        .filter((p) => p.suppliers.length > 0);
    }
    return products;
  }, [allProducts, showAvailableOnly]);

  const isLoading = rfqLoading || comparisonLoading;
  const isError = rfqError || comparisonError;

  if (isLoading) return <QuotationsListSkeleton />;

  if (isError || !rfq) {
    return (
      <PageContainer>
        <PageHeader title={tc('pageTitleError')} breadcrumb={[{ label: t('title'), href: ROUTES.PROCUREMENT }, { label: tc('pageTitleError') }]} />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ScrollText size={48} className="text-destructive mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('failedToLoad')}</h3>
          <p className="text-muted-foreground mb-6">{tc('failedLoadDesc')}</p>
          <Button variant="outline" onClick={() => router.push(ROUTES.PROCUREMENT)}>{t('backToProcurement')}</Button>
        </div>
      </PageContainer>
    );
  }

  if (allProducts.length === 0) {
    return (
      <PageContainer>
        <PageHeader title={`${tc('pageTitleError')} — ${rfq.rfqNumber}`} description={rfq.title} backHref={ROUTES.PROCUREMENT_DETAIL(rfq.id)} breadcrumb={[{ label: t('title'), href: ROUTES.PROCUREMENT }, { label: (rfq.rfqNumber && rfq.rfqNumber.length < 20) ? rfq.rfqNumber : rfq.title, href: ROUTES.PROCUREMENT_DETAIL(rfq.id) }, { label: tc('breadcrumbCompare') }]} />
        <EmptyState icon={ScrollText} title={tc('pageTitleEmpty')} description={tc('emptyDesc')} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={tc('pageTitle')}
        description={`${rfq.rfqNumber} — ${rfq.title}`}
        backHref={ROUTES.PROCUREMENT_QUOTATIONS(rfq.id)}
        breadcrumb={[
          { label: t('title'), href: ROUTES.PROCUREMENT },
          { label: (rfq.rfqNumber && rfq.rfqNumber.length < 20) ? rfq.rfqNumber : rfq.title, href: ROUTES.PROCUREMENT_DETAIL(rfq.id) },
          { label: t('viewQuotations'), href: ROUTES.PROCUREMENT_QUOTATIONS(rfq.id) },
          { label: tc('breadcrumbCompare') },
        ]}
        actions={undefined}
      />

      {fullyOrdered && (
        <InlineNotice variant="success" className="mb-6">
          <p className="text-sm font-medium text-foreground">{tc('orderPlacedNotice')}</p>
        </InlineNotice>
      )}
      {!fullyOrdered && !hasQuotes && allProducts.length > 0 && (
        <InlineNotice variant="warning" className="mb-6">
          <p className="text-sm font-medium text-foreground">{tc('noQuotationsNotice')}</p>
        </InlineNotice>
      )}

      {hasQuotes && !fullyOrdered && <AdvisorPanel rfqId={rfq.id} />}

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-lg font-bold tabular-nums text-foreground">{kpis.uniqueSuppliers}</div>
          <div className="text-[11px] text-muted-foreground leading-tight">{tc('kpiUniqueSuppliers')}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-lg font-bold tabular-nums text-foreground">{formatCurrency(kpis.totalQuotationValue, preferredCurrency)}</div>
          <div className="text-[11px] text-muted-foreground leading-tight">{tc('kpiTotalValue')}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-lg font-bold tabular-nums text-primary">{formatCurrency(kpis.totalSavings, preferredCurrency)}</div>
          <div className="text-[11px] text-muted-foreground leading-tight">{tc('kpiTotalSavings')}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-lg font-bold tabular-nums text-foreground">{Math.round(kpis.availabilityRate * 100)}%</div>
          <div className="text-[11px] text-muted-foreground leading-tight">{tc('kpiFullyAvailable')}</div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          <Card>
            <CardHeader
              title={tc('priorityTitle')}
              subtitle={tc('prioritySubtitle')}
              action={
                can('award.create') ? (
                  fullyOrdered ? (
                    <StatusBadge variant="success" label={tc('orderPlaced')} dot />
                  ) : (
                  <Button
                    onClick={async () => {
                      if (entitlementCheck && (!entitlementCheck.allowed || entitlementCheck.limitReached)) {
                        setPaywallOpen(true);
                        return;
                      }
                      setAwardModal({ open: true, loading: true });
                      try {
                        const response = await api.get<ComparisonResponse>(`/api/rfqs/${id}/comparison?all=true`);
                        const fetchedProducts = response.data.products;
                        const recs = new Map<string, ComparisonRecommendation>();
                        for (const p of fetchedProducts) {
                          if (p.recommendation) recs.set(p.rfqItemId, p.recommendation);
                        }
                        modalProductsRef.current = fetchedProducts;
                        modalRecommendationsRef.current = recs;
                        setModalProducts(fetchedProducts);
                        setModalRecommendations(recs);
                        setAwardModal({ open: true, loading: false });
                      } catch {
                        setAwardModal({ open: false });
                      }
                    }}
                    size="sm"
                    className="w-full sm:w-auto"
                    isLoading={awardModal.loading ?? false}
                  >
                    {tc('suggestPurchase')}
                  </Button>
                  )
                ) : undefined
              }
            />
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-4 px-4 sm:px-6 pb-4">
              <div className="flex items-center gap-3">
                <FormCheckbox
                  label={tc('showAvailableOnly')}
                  checked={showAvailableOnly}
                  onChange={() => setShowAvailableOnly((p) => !p)}
                />
              </div>
              <div className="w-full sm:w-56 sm:ml-auto">
                <SearchableSelect
                  value={factorValues}
                  onChange={handleFactorsChange}
                  multiple
                  exclusiveValues={['recommended']}
                  options={[
                    { value: 'recommended', label: tc('recommended') },
                    { value: 'price', label: tc('lowestPrice') },
                    { value: 'availability', label: tc('highestAvailability') },
                    { value: 'expiry', label: tc('bestExpiry') },
                    { value: 'discount', label: tc('bestDiscount') },
                    { value: 'freeQty', label: tc('bestFreeQty') },
                    { value: 'moq', label: tc('lowestMOQ') },
                  ]}
                  placeholder={tc('priorityPlaceholder')}
                  searchPlaceholder={tc('prioritySearchPlaceholder')}
                />
              </div>
            </div>

            <div className="hidden md:block">
            <div
              ref={scrollRef}
              className="overflow-x-auto cursor-grab select-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
              onMouseDown={dragHandlers.onMouseDown}
              onMouseUp={dragHandlers.onMouseUp}
              onMouseMove={dragHandlers.onMouseMove}
              onMouseLeave={dragHandlers.onMouseUp}
            >
              <table className="w-full border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-muted/50">
                    <th className="md:sticky md:left-0 z-20 bg-card text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableProduct')}
                    </th>
                    <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableSupplier')}
                    </th>
                    <th className="text-right px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableEffUnitCost')}
                    </th>
                    <th className="text-right px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableUnitPrice')}
                    </th>
                    <th className="text-right px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableDiscount')}
                    </th>
                    <th className="text-left px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tablePromo')}
                    </th>
                    <th className="text-right px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableEffectiveTotal')}
                    </th>
                    <th className="text-left px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableAvailability')}
                    </th>
                    <th className="text-right px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableMOQ')}
                    </th>
                    <th className="text-left px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">
                      {tc('tableLeadTime')}
                    </th>
                    <th className="text-left px-2 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-b border-border">
                      {tc('tableExpiry')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProducts.map((product) => {
                    const rowCount = product.suppliers.length || 1;
                    const isExpanded = expandedGroups.has(product.rfqItemId);
                    const hasDetails = !!product.specifications;

                    if (rowCount === 0) {
                      return (
                        <tr key={product.rfqItemId} className="border-b border-border hover:bg-muted/10 transition-colors">
                          <td className="md:sticky md:left-0 z-10 bg-card px-4 py-4 border-r border-border">
                            <div className="flex flex-col justify-center">
                              <div className="font-medium text-sm text-foreground">{product.productName}</div>
                              {product.specifications && <div className="text-xs text-muted-foreground mt-0.5">{product.specifications}</div>}
                              <div className="text-xs text-muted-foreground mt-1.5">{tc('tableQty')} <span className="font-medium text-foreground">{product.quantity.toLocaleString()}</span></div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 border-r border-border" colSpan={10}>
                            <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                              <Info size={14} />
                              {tc('tableNoQuotes')}
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const rec = product.recommendation;

                    const productRows = product.suppliers.map((offer, ri) => {
                      const isRecommended = rec?.supplierId === offer.supplierId;

                      return (
                        <tr
                          key={`${product.rfqItemId}-${offer.supplierId}`}
                          className={`border-b border-border transition-colors hover:bg-muted/10 ${ri % 2 === 1 ? 'bg-muted/5' : ''}`}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            ctxMenu.setPosition({ x: e.clientX, y: e.clientY });
                            setMenuRow({ supplierId: offer.supplierId, supplierName: offer.supplierName, quotationId: offer.quotationId, rfqItemId: product.rfqItemId });
                          }}
                          onPointerDown={ctxMenu.triggerProps.onPointerDown}
                          onPointerUp={ctxMenu.triggerProps.onPointerUp}
                          onPointerLeave={ctxMenu.triggerProps.onPointerLeave}
                        >
                          {ri === 0 && (
                            <td
                              rowSpan={rowCount}
                              className="md:sticky md:left-0 z-10 bg-card px-3 py-2.5 border-r border-border align-middle"
                            >
                              <div className="flex flex-col justify-center">
                                <div className="flex items-center gap-2">
                                  {hasDetails && (
                                    <button
                                      onClick={() => toggleGroup(product.rfqItemId)}
                                      className="flex-shrink-0 w-5 h-5 flex items-center justify-center rounded hover:bg-muted/50 transition-colors"
                                    >
                                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    </button>
                                  )}
                                  <div className="text-sm font-semibold text-foreground">{product.productName}</div>
                                </div>
                                <div className="flex items-center gap-3 mt-1.5">
                                  <span className="text-[11px] text-muted-foreground">{tc('tableReq')} <span className="font-medium text-foreground">{product.quantity.toLocaleString()}</span></span>
                                  {(product.awardedQuantity ?? 0) > 0 && (
                                    <span className="text-[11px] text-muted-foreground">{tc('tableAwarded')} <span className="font-medium text-amber-600">{(product.awardedQuantity ?? 0).toLocaleString()}</span></span>
                                  )}
                                  <span className="text-[11px] text-muted-foreground">{tc('tableRemaining')} <span className={`font-medium ${(product.remainingQuantity ?? product.quantity) === 0 ? 'text-success' : 'text-foreground'}`}>{(product.remainingQuantity ?? product.quantity).toLocaleString()}</span></span>
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">{tc('tableOffers')} <span className="font-medium text-foreground">{rowCount}</span></div>
                                {rec && <RecommendationSummary recommendation={rec} compact />}
                              </div>
                            </td>
                          )}

                          <td
                            className={`px-3 py-2.5 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}
                          >
                            <div className="flex items-center gap-2">
                              <div className="relative w-6 h-6 rounded-full overflow-hidden bg-primary/10 flex-shrink-0 flex items-center justify-center">
                                <span className="text-[11px] font-bold leading-none text-primary">
                                  {offer.supplierName?.trim()?.[0]?.toUpperCase() ?? '?'}
                                </span>
                              </div>
                              <div className="flex flex-col min-w-0 max-w-[180px]">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[13px] font-medium text-foreground truncate">{offer.supplierName}</span>
                                  {isRecommended && <CheckCircle size={14} className="text-success-foreground fill-success flex-shrink-0" strokeWidth={2.5} />}
                                </div>
                                <div className="flex flex-wrap gap-1 mt-0.5">
{(offer.winners ?? []).map((factor) => (
  <span key={factor} className="text-[9px] px-1 py-px rounded bg-muted font-medium text-muted-foreground leading-none">
    {tc('tableBest')} {factorLabels[factor]}
  </span>
))}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                            <div className="text-sm font-bold tabular-nums text-foreground">
                              {formatCurrency(offer.effectiveUnitCost, preferredCurrency)}
                            </div>
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                            <div className="text-[13px] text-foreground tabular-nums">{formatCurrency(offer.unitPrice, preferredCurrency)}</div>
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                            {offer.discountPercent > 0 ? (
                              <div className="text-[13px] font-medium text-success tabular-nums">-{offer.discountPercent}%</div>
                            ) : (
                              <span className="text-[13px] text-muted-foreground/30">&mdash;</span>
                            )}
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                            {offer.promoQuantity && offer.freeUnits ? (
                              <div className="text-[12px] text-foreground tabular-nums leading-tight">{tc('promoFormat', { promoQty: offer.promoQuantity, free: offer.freeUnits })}</div>
                            ) : (
                              <span className="text-[13px] text-muted-foreground/30">&mdash;</span>
                            )}
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                            <div className="text-[13px] font-semibold text-foreground tabular-nums">
                              {formatCurrency(offer.effectiveTotal, preferredCurrency)}
                            </div>
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                            {offer.availability === 'UNAVAILABLE' ? (
                              <StatusBadge variant="destructive" label={tc('availabilityUnavailable')} dot />
                            ) : offer.availability === 'PARTIAL' ? (
                              <StatusBadge variant="warning" label={tc('availabilityPartial', { qty: offer.availableQuantity ?? 0 })} dot />
                            ) : (
                              <StatusBadge variant="success" label={tc('availabilityFull')} dot />
                            )}
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                            {offer.moq ? (
                              <div className="text-[13px] font-medium text-foreground tabular-nums">{offer.moq}</div>
                            ) : (
                              <span className="text-[13px] text-muted-foreground/30">&mdash;</span>
                            )}
                          </td>

                          <td className={`px-2 py-2.5 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                            {offer.leadTimeDays ? (
                              <div className="text-[13px] text-foreground tabular-nums">{formatDays(offer.leadTimeDays, tc)}</div>
                            ) : (
                              <span className="text-[13px] text-muted-foreground/30">&mdash;</span>
                            )}
                          </td>

                          <td className={`px-2 py-2.5 ${isRecommended ? 'bg-success/5' : ''}`}>
                            {offer.expiryDate ? (() => {
                              const status = getExpiryStatus(offer.expiryDate, locale);
                              return (
                                <div className="flex items-center gap-1.5">
                                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${status.dot}`} />
                                  <span className={`text-[13px] tabular-nums ${status.color}`}>{status.label}</span>
                                </div>
                              );
                            })() : (
                              <span className="text-[13px] text-muted-foreground/30">&mdash;</span>
                            )}
                          </td>
                        </tr>
                      );
                    });

                    if (isExpanded && hasDetails) {
                      const detailsRow = (
                        <tr key={`${product.rfqItemId}-details`} className="bg-muted/30 border-b-2 border-border">
                          <td colSpan={11} className="px-6 py-4">
                            <div className="bg-card rounded-lg border border-border p-4">
                              <div className="text-xs font-semibold text-foreground uppercase tracking-wider mb-3">
                                {tc('tableProductInfo')}
                              </div>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <div className="text-xs text-muted-foreground mb-1">{tc('tableProductName')}</div>
                                  <div className="text-sm font-medium text-foreground">{product.productName}</div>
                                </div>
                                <div>
                                  <div className="text-xs text-muted-foreground mb-1">{tc('tableRequestedQty')}</div>
                                  <div className="text-sm font-medium text-foreground">{product.quantity.toLocaleString()} {tc('tableUnits')}</div>
                                </div>
                                {product.specifications && (
                                  <div className="col-span-2">
                                    <div className="text-xs text-muted-foreground mb-1">{tc('tableSpecifications')}</div>
                                    <div className="text-sm text-foreground">{product.specifications}</div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                      return [...productRows, detailsRow];
                    }

                    return productRows;
                  })}
                </tbody>
              </table>
            </div>
            </div>

            <div className="md:hidden flex flex-col gap-4 p-4 pt-0 mt-2">
              {visibleProducts.map((product) => {
                const rowCount = product.suppliers.length || 1;
                const rec = product.recommendation;
                
                return (
                  <div key={`mobile-${product.rfqItemId}`} className="border border-border rounded-lg bg-card overflow-hidden shadow-sm">
                    <div className="p-3 bg-muted/30 border-b border-border flex flex-col gap-1.5">
                      <div className="font-semibold text-sm text-foreground">{product.productName}</div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-[11px] text-muted-foreground">{tc('tableReq')} <span className="font-medium text-foreground">{product.quantity.toLocaleString()}</span></span>
                        {(product.awardedQuantity ?? 0) > 0 && (
                          <span className="text-[11px] text-muted-foreground">{tc('tableAwarded')} <span className="font-medium text-amber-600">{(product.awardedQuantity ?? 0).toLocaleString()}</span></span>
                        )}
                        <span className="text-[11px] text-muted-foreground">{tc('tableRemaining')} <span className={`font-medium ${(product.remainingQuantity ?? product.quantity) === 0 ? 'text-success' : 'text-foreground'}`}>{(product.remainingQuantity ?? product.quantity).toLocaleString()}</span></span>
                      </div>
                      {product.specifications && (
                        <div className="text-[11px] text-muted-foreground mt-1 bg-background p-2 rounded border border-border">
                          {product.specifications}
                        </div>
                      )}
                      {rec && <RecommendationSummary recommendation={rec} compact />}
                    </div>

                    {rowCount === 0 || product.suppliers.length === 0 ? (
                      <div className="p-4 text-center text-[13px] text-muted-foreground flex items-center justify-center gap-2">
                        <Info size={14} />
                        {tc('tableNoQuotes')}
                      </div>
                    ) : (
                      <div className="overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                        <table className="w-full border-collapse whitespace-nowrap">
                          <thead>
                            <tr className="bg-muted/10">
                              <th className="text-left px-3 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableSupplier')}</th>
                              <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableEffUnitCost')}</th>
                              <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableUnitPrice')}</th>
                              <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableDiscount')}</th>
                              <th className="text-left px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tablePromo')}</th>
                              <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableEffectiveTotal')}</th>
                              <th className="text-left px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableAvailability')}</th>
                              <th className="text-right px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableMOQ')}</th>
                              <th className="text-left px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-r border-b border-border">{tc('tableLeadTime')}</th>
                              <th className="text-left px-2 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-b border-border">{tc('tableExpiry')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {product.suppliers.map((offer, ri) => {
                              const isRecommended = rec?.supplierId === offer.supplierId;
                              return (
                                <tr
                                  key={`mob-${offer.supplierId}`}
                                  className={`border-b border-border transition-colors hover:bg-muted/10 ${ri % 2 === 1 ? 'bg-muted/5' : ''}`}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    ctxMenu.setPosition({ x: e.clientX, y: e.clientY });
                                    setMenuRow({ supplierId: offer.supplierId, supplierName: offer.supplierName, quotationId: offer.quotationId, rfqItemId: product.rfqItemId });
                                  }}
                                  onPointerDown={ctxMenu.triggerProps.onPointerDown}
                                  onPointerUp={ctxMenu.triggerProps.onPointerUp}
                                  onPointerLeave={ctxMenu.triggerProps.onPointerLeave}
                                >
                                  <td className={`px-3 py-2 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                                    <div className="flex items-center gap-2">
                                      <div className="relative w-5 h-5 rounded-full overflow-hidden bg-primary/10 flex-shrink-0 flex items-center justify-center">
                                        <span className="text-[10px] font-bold leading-none text-primary">
                                          {offer.supplierName?.trim()?.[0]?.toUpperCase() ?? '?'}
                                        </span>
                                      </div>
                                      <div className="flex flex-col min-w-0 max-w-[150px]">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[12px] font-medium text-foreground truncate">{offer.supplierName}</span>
                                          {isRecommended && <CheckCircle size={12} className="text-success-foreground fill-success flex-shrink-0" strokeWidth={2.5} />}
                                        </div>
                                        <div className="flex flex-wrap gap-1 mt-0.5">
                                              {(offer.winners ?? []).map((factor) => (
                                                <span key={factor} className="text-[9px] px-1 py-px rounded bg-muted font-medium text-muted-foreground leading-none">
                                                  {tc('tableBest')} {factorLabels[factor]}
                                                </span>
                                              ))}
                                            </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                    <div className="text-[12px] font-bold tabular-nums text-foreground">{formatCurrency(offer.effectiveUnitCost, preferredCurrency)}</div>
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                    <div className="text-[12px] text-foreground tabular-nums">{formatCurrency(offer.unitPrice, preferredCurrency)}</div>
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                    {offer.discountPercent > 0 ? (
                                      <div className="text-[12px] font-medium text-success tabular-nums">-{offer.discountPercent}%</div>
                                    ) : (
                                      <span className="text-[12px] text-muted-foreground/30">&mdash;</span>
                                    )}
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                                    {offer.promoQuantity && offer.freeUnits ? (
                                      <div className="text-[11px] text-foreground tabular-nums leading-tight">{tc('promoFormat', { promoQty: offer.promoQuantity, free: offer.freeUnits })}</div>
                                    ) : (
                                      <span className="text-[12px] text-muted-foreground/30">&mdash;</span>
                                    )}
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                    <div className="text-[12px] font-semibold text-foreground tabular-nums">{formatCurrency(offer.effectiveTotal, preferredCurrency)}</div>
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                                    {offer.availability === 'UNAVAILABLE' ? (
                                      <StatusBadge variant="destructive" label={tc('availabilityUnavailable')} dot />
                                    ) : offer.availability === 'PARTIAL' ? (
                                      <StatusBadge variant="warning" label={tc('availabilityPartial', { qty: offer.availableQuantity ?? 0 })} dot />
                                    ) : (
                                      <StatusBadge variant="success" label={tc('availabilityFull')} dot />
                                    )}
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border text-right ${isRecommended ? 'bg-success/5' : ''}`}>
                                    {offer.moq ? <div className="text-[12px] font-medium text-foreground tabular-nums">{offer.moq}</div> : <span className="text-[12px] text-muted-foreground/30">&mdash;</span>}
                                  </td>
                                  <td className={`px-2 py-2 border-r border-border ${isRecommended ? 'bg-success/5' : ''}`}>
                                    {offer.leadTimeDays ? <div className="text-[12px] text-foreground tabular-nums">{formatDays(offer.leadTimeDays, tc)}</div> : <span className="text-[12px] text-muted-foreground/30">&mdash;</span>}
                                  </td>
                                  <td className={`px-2 py-2 ${isRecommended ? 'bg-success/5' : ''}`}>
                                    {offer.expiryDate ? (() => {
                                      const status = getExpiryStatus(offer.expiryDate, locale);
                                      return (
                                        <div className="flex items-center gap-1.5">
                                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${status.dot}`} />
                                          <span className={`text-[12px] tabular-nums ${status.color}`}>{status.label}</span>
                                        </div>
                                      );
                                    })() : (
                                      <span className="text-[12px] text-muted-foreground/30">&mdash;</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div ref={sentinelCallback} className="h-4" />

            {isFetchingNextPage && (
              <div className="flex justify-center py-4">
                <LoadingSpinner size="sm" />
              </div>
            )}

            <div className="flex items-center justify-between px-6 py-3 border-t border-border">
              <span className="text-xs text-muted-foreground">
                {tc('tableFooterProducts', { visible: visibleProducts.length, total: meta.totalProducts })} &middot; {tc('tableFooterSuppliers', { count: meta.totalSuppliers })}
              </span>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><XCircle size={10} className="text-destructive" /> {tc('tableFooterUnavailable')}</span>
              </div>
            </div>
          </Card>
        </div>

        {ctxMenu.position && menuRow && (
          <ContextMenuContent
            items={[
              ...(can('award.create')
                ? [{ label: tc('contextPlaceOrder'), onClick: () => openAwardModal({ supplierId: menuRow.supplierId, rfqItemId: menuRow.rfqItemId }) }]
                : []),
              { label: tc('contextViewQuotation'), onClick: () => router.push(ROUTES.QUOTATION_DETAIL(menuRow.quotationId)) },
            ]}
            position={ctxMenu.position}
            onClose={() => { ctxMenu.close(); setMenuRow(null); }}
          />
        )}

        <div className="w-full lg:w-[280px] flex-shrink-0 space-y-4">
          {comparisonPages?.pages[0]?.insights && comparisonPages.pages[0].insights.length > 0 && (
            <Card>
              <CardHeader title={tc('insightsTitle')} subtitle={tc('insightsSubtitle')} />
              <div className="p-4 space-y-2.5">
                {comparisonPages.pages[0].insights.map((insight, idx) => {
                  const iconMap = { price: TrendingUp, availability: CheckCircle2, expiry: XCircle, discount: TrendingUp, freeQty: TrendingUp, moq: TrendingUp } as const;
                  const insightLabels: Record<string, string> = { price: tc('insightBestPrice'), availability: tc('insightBestAvailability'), expiry: tc('insightBestExpiry'), discount: tc('insightBestDiscount'), freeQty: tc('insightBestFreeQty'), moq: tc('insightLowestMOQ') };
                  const Icon = iconMap[insight.type];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => can('award.create') && openAwardModal({ supplierId: insight.supplierId })}
                      className="w-full text-left p-3 rounded-lg border border-border hover:bg-muted/20 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <Icon size={14} className="text-muted-foreground" />
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{insightLabels[insight.type]}</span>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-foreground">{insight.metric}</span>
                      </div>
                      <div className="text-sm font-semibold text-foreground">{insight.supplierName}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">{insight.reason}</div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title={tc('howItWorksTitle')} />
            <div className="p-4 space-y-3 text-sm text-muted-foreground">
              <p>{tc('howItWorks1')}</p>
              <p className="text-xs">{tc('howItWorks2')}</p>
              <div className="rounded-lg bg-muted/80 flex items-center justify-center h-36 relative">
                <div className="w-12 h-12 rounded-full bg-background/90 flex items-center justify-center shadow-sm">
                  <Play size={20} className="text-foreground ml-0.5" />
                </div>
              </div>
              <p className="text-[11px] text-center -mt-1">{tc('howItWorksVideo')}</p>
            </div>
          </Card>
        </div>
      </div>

      {awardModal.open && !awardModal.loading && (
        <AwardModal
          rfq={rfq}
          products={modalProducts ?? allProducts}
          preselectedSupplierId={awardModal.supplierId}
          preselectedItemId={awardModal.rfqItemId}
          recommendations={modalRecommendations ?? recommendations}
          onClose={() => { setAwardModal({ open: false }); setModalProducts(null); setModalRecommendations(null); modalProductsRef.current = []; modalRecommendationsRef.current = new Map(); }}
          mutation={acceptMutation}
          tc={tc}
          tq={tq}
          locale={locale}
        />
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

const QuantityInput = memo(function QuantityInput({
  value,
  max,
  moq,
  disabled,
  onChange,
}: {
  value: number;
  max: number;
  moq: number | null;
  disabled: boolean;
  onChange: (v: number) => void;
}) {
  const [local, setLocal] = useState(String(value));
  const prevValue = useRef(value);

  useEffect(() => {
    if (prevValue.current !== value) {
      setLocal(String(value));
      prevValue.current = value;
    }
  }, [value]);

  const handleBlur = useCallback(() => {
    const raw = local.trim();
    if (raw === '' || raw === '-' || raw === '.') {
      setLocal('0');
      onChange(0);
      return;
    }
    const num = parseInt(raw, 10);
    if (isNaN(num) || num < 0) {
      setLocal('0');
      onChange(0);
      return;
    }
    let clamped = num;
    if (clamped > 0 && moq != null && clamped < moq) {
      clamped = moq;
    }
    if (clamped > max) {
      clamped = max;
    }
    if (clamped !== num) {
      setLocal(String(clamped));
    }
    onChange(clamped);
  }, [local, max, moq, onChange]);

  return (
    <input
      type="text"
      inputMode="numeric"
      value={local}
      onChange={(e) => {
        setLocal(e.target.value);
      }}
      onBlur={handleBlur}
      className="w-16 px-2 py-1 text-right text-[13px] tabular-nums rounded-input border bg-card text-foreground placeholder:text-muted-foreground transition-all focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 disabled:opacity-50"
      disabled={disabled}
    />
  );
});

const QtyCell = memo(function QtyCell({
  itemId,
  allProducts,
  awardInputs,
  maxAward,
  onQuantityChange,
  isPending,
  tc,
}: {
  itemId: string;
  allProducts: ComparisonProduct[];
  awardInputs: Record<string, { supplierId: string; quantity: number }>;
  maxAward: (rfqItemId: string, supplierId: string) => number;
  onQuantityChange: (rfqItemId: string, value: number) => void;
  isPending: boolean;
  tc?: (key: string, values?: Record<string, string | number | Date>) => string;
}) {
  const onChange = useCallback((v: number) => onQuantityChange(itemId, v), [itemId, onQuantityChange]);
  const product = allProducts.find((p) => p.rfqItemId === itemId);
  const remaining = product ? (product.remainingQuantity ?? product.quantity) : 0;
  if (remaining <= 0) {
    return (
      <div className="flex items-center justify-end gap-1">
        <CheckCircle2 size={12} className="text-success" />
        <span className="text-[11px] text-success font-medium">{tc?.('awardFullyAwarded') ?? 'Fully awarded'}</span>
      </div>
    );
  }
  const input = awardInputs[itemId];
  const max = maxAward(itemId, input?.supplierId ?? '');
  const offer = input?.supplierId ? product?.suppliers.find((s) => s.supplierId === input.supplierId) : null;

  return (
    <div className="flex flex-col items-end gap-0.5">
      <QuantityInput
        value={input?.quantity ?? 0}
        max={max}
        moq={offer?.moq ?? null}
        disabled={isPending || !input?.supplierId}
        onChange={onChange}
      />
      {offer?.moq != null && (
        <span className="text-[10px] text-muted-foreground">{tc?.('awardMOQ', { moq: offer.moq }) ?? `MOQ ${offer.moq}`}</span>
      )}
      {input?.supplierId && offer && offer.availability !== 'FULL' && (() => {
        if (offer.availability === 'PARTIAL' && offer.availableQuantity != null) {
          const rem = product?.remainingQuantity ?? product?.quantity ?? 0;
          const avail = Math.min(rem, offer.availableQuantity);
          return <span className="text-[10px] text-warning">{tc?.('awardMaxAvail', { avail }) ?? `max ${avail}`}</span>;
        }
        return <span className="text-[10px] text-destructive">{tc?.('awardUnavailable') ?? 'unavailable'}</span>;
      })()}
    </div>
  );
});

function AwardModal({
  rfq,
  products,
  preselectedSupplierId,
  preselectedItemId,
  recommendations,
  onClose,
  mutation,
  tc,
  tq,
  locale,
}: {
  rfq: { id: string };
  products: ComparisonProduct[];
  preselectedSupplierId?: string;
  preselectedItemId?: string;
  recommendations?: Map<string, ComparisonRecommendation>;
  onClose: () => void;
  mutation: ReturnType<typeof useAcceptQuotations>;
  tc: (key: string, values?: Record<string, string | number | Date>) => string;
  tq: (key: string, values?: Record<string, string | number | Date>) => string;
  locale: string;
}) {
  const router = useRouter();
  const { preferredCurrency } = useCurrencyContext();
  const displayProducts = useMemo(() => {
    if (!products) return [];
    if (preselectedSupplierId && preselectedItemId) {
      return products.filter((p) => p.rfqItemId === preselectedItemId && p.suppliers.some((s) => s.supplierId === preselectedSupplierId));
    }
    if (preselectedSupplierId) {
      return products.filter((p) =>
        p.suppliers.some((s) => s.supplierId === preselectedSupplierId),
      );
    }
    return products.filter((p) => (p.remainingQuantity ?? p.quantity) > 0);
  }, [products, preselectedSupplierId, preselectedItemId]);

  const supplierNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of (products ?? [])) {
      for (const s of p.suppliers) {
        map.set(s.supplierId, s.supplierName);
      }
    }
    return map;
  }, [products]);

  const [awardInputs, setAwardInputs] = useState<
    Record<string, { supplierId: string; quantity: number }>
  >(() => {
    const initial: Record<string, { supplierId: string; quantity: number }> = {};
    const prods = displayProducts;
    for (const product of prods) {
      const sid = preselectedSupplierId || recommendations?.get(product.rfqItemId)?.supplierId || '';
      const offer = sid ? product.suppliers.find((s) => s.supplierId === sid) : null;
      let qty = 0;
      if (offer && offer.availability !== 'UNAVAILABLE') {
        const remaining = product.remainingQuantity ?? product.quantity;
        if (remaining > 0) {
          const supplierMax = offer.availableQuantity ?? remaining;
          qty = Math.min(remaining, supplierMax);
          if (qty > 0 && offer.moq != null && qty < offer.moq) qty = offer.moq;
        }
      }
      initial[product.rfqItemId] = { supplierId: sid, quantity: qty };
    }
    return initial;
  });

  const allProducts = useMemo(() => products ?? [], [products]);

  // Products where the engine suggested splitting the quantity across several
  // suppliers. Pre-applied unless the modal was opened for one supplier; the
  // user can switch any of them back to a single supplier.
  const [splitItems, setSplitItems] = useState<Record<string, SuggestedAllocation[]>>(() => {
    const init: Record<string, SuggestedAllocation[]> = {};
    if (preselectedSupplierId) return init;
    for (const product of displayProducts) {
      const allocs = recommendations?.get(product.rfqItemId)?.allocations;
      if (allocs && allocs.length > 1) init[product.rfqItemId] = allocs;
    }
    return init;
  });

  const applySingleSupplier = useCallback((rfqItemId: string) => {
    setSplitItems((prev) => {
      const next = { ...prev };
      delete next[rfqItemId];
      return next;
    });
  }, []);

  const applySuggestedSplit = useCallback((rfqItemId: string) => {
    const allocs = recommendations?.get(rfqItemId)?.allocations;
    if (!allocs || allocs.length < 2) return;
    setSplitItems((prev) => ({ ...prev, [rfqItemId]: allocs }));
  }, [recommendations]);

  /** What will actually be ordered for a product: split lines or the single selection. */
  const linesFor = useCallback((rfqItemId: string) => {
    const product = allProducts.find((p) => p.rfqItemId === rfqItemId);
    if (!product) return [];
    const split = splitItems[rfqItemId];
    if (split) {
      return split.flatMap((a) => {
        const offer = product.suppliers.find((s) => s.quotationItemId === a.quotationItemId);
        return offer && a.quantity > 0 ? [{ offer, quantity: a.quantity }] : [];
      });
    }
    const input = awardInputs[rfqItemId];
    if (!input?.supplierId || input.quantity < 1) return [];
    const offer = product.suppliers.find((s) => s.supplierId === input.supplierId);
    return offer ? [{ offer, quantity: input.quantity }] : [];
  }, [allProducts, splitItems, awardInputs]);

  const renderSplitCell = (rfqItemId: string, column: 'discount' | 'promo' | 'availability' | 'expiry' | 'unitPrice' | 'total') => {
    if (!splitItems[rfqItemId]) return undefined;
    const lines = linesFor(rfqItemId);
    const qty = lines.reduce((a, l) => a + l.quantity, 0);
    const total = lines.reduce((a, l) => a + l.offer.effectiveUnitCost * l.quantity, 0);
    if (column === 'availability') return <StatusBadge variant="primary" label={tc('splitBadge')} dot />;
    if (column === 'unitPrice') {
      return <div className="text-right text-sm tabular-nums text-foreground">{qty > 0 ? formatCurrency(total / qty, preferredCurrency) : '—'}</div>;
    }
    if (column === 'total') {
      return <div className="text-right text-sm font-semibold tabular-nums text-foreground">{formatCurrency(total, preferredCurrency)}</div>;
    }
    return <span className="text-[11px] text-muted-foreground">{tc('splitMixed')}</span>;
  };

  const maxAward = useCallback((rfqItemId: string, supplierId: string): number => {
    if (!supplierId) return 0;
    const product = allProducts.find((p) => p.rfqItemId === rfqItemId);
    if (!product) return 0;
    const remaining = product.remainingQuantity ?? product.quantity;
    if (remaining <= 0) return 0;
    const offer = product.suppliers.find((s) => s.supplierId === supplierId);
    if (!offer || offer.availability === 'UNAVAILABLE') return 0;
    const supplierMax = offer.availableQuantity ?? remaining;
    return Math.min(remaining, supplierMax);
  }, [allProducts]);

  const handleQuantityChange = useCallback((rfqItemId: string, value: number) => {
    setAwardInputs((prev) => {
      const current = prev[rfqItemId];
      if (!current) return prev;
      const max = maxAward(rfqItemId, current.supplierId);
      let qty = value > 0 ? value : 0;
      if (qty > max) qty = max;
      return { ...prev, [rfqItemId]: { ...current, quantity: qty } };
    });
  }, [maxAward]);

  const handleSupplierChange = (rfqItemId: string, supplierId: string) => {
    const max = maxAward(rfqItemId, supplierId);
    setAwardInputs((prev) => {
      const product = allProducts.find((p) => p.rfqItemId === rfqItemId);
      const offer = product?.suppliers.find((s) => s.supplierId === supplierId);
      let qty = Math.min(prev[rfqItemId]?.quantity ?? 0, max);
      if (qty > 0 && offer?.moq != null && qty < offer.moq) qty = offer.moq;
      if (qty > max) qty = max;
      return { ...prev, [rfqItemId]: { supplierId, quantity: qty } };
    });
  };

  const handleSubmit = () => {
    const allocations: AcceptQuotationInput['allocations'] = [];

    for (const product of allProducts) {
      for (const line of linesFor(product.rfqItemId)) {
        allocations.push({
          quotationItemId: line.offer.quotationItemId,
          awardedQuantity: Math.round(line.quantity),
        });
      }
    }

    if (allocations.length === 0) {
      toast.error(tc('awardErrorNoSelection'));
      return;
    }

    mutation.mutate(
      { rfqId: rfq.id, data: { allocations } },
      {
        onSuccess: () => {
          onClose();
          router.push(ROUTES.PROCUREMENT_QUOTATIONS(rfq.id));
        },
      },
    );
  };

  const totalCost = useMemo(() => {
    let sum = 0;
    for (const product of allProducts) {
      for (const line of linesFor(product.rfqItemId)) {
        sum += line.offer.effectiveUnitCost * line.quantity;
      }
    }
    return sum;
  }, [allProducts, linesFor]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => { if (e.target === e.currentTarget && !mutation.isPending) onClose(); }}
    >
      <div
        className="w-full max-w-[1440px] flex flex-col bg-card rounded-card shadow-lg max-h-[calc(100vh-2rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{tc('awardTitle')}</h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              {preselectedSupplierId
                ? (
                  <>
                    {tc('awardRecommendation')} <span className="font-medium text-foreground">{supplierNames.get(preselectedSupplierId) ?? 'Unknown'}</span>
                    {' — '}{displayProducts.length} {displayProducts.length !== 1 ? tc('awardItems') : tc('awardItems')} matched
                  </>
                )
                : tc('awardPreSelected')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <DataTable
            columns={[
              {
                header: tc('tableProduct'),
                accessorKey: 'productName',
                cell: ({ row }) => (
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{row.original.productName}</span>
                    </div>
                    {row.original.specifications && (
                      <div className="text-[11px] text-muted-foreground">{row.original.specifications}</div>
                    )}
                  </div>
                ),
              },
              {
                header: tc('tableSupplier'),
                id: 'supplier',
                cell: ({ row }) => {
                  const item = row.original;
                  const product = allProducts.find((p) => p.rfqItemId === item.id);
                  const input = awardInputs[item.id];
                  const candidates = product?.suppliers ?? [];
                  const split = splitItems[item.id];
                  if (split) {
                    return (
                      <div className="max-w-[240px] flex flex-col gap-0.5">
                        {split.map((a) => (
                          <div key={a.quotationItemId} className="text-sm text-foreground truncate">
                            {a.supplierName} <span className="text-muted-foreground tabular-nums">× {a.quantity.toLocaleString()}</span>
                          </div>
                        ))}
                        <button type="button" onClick={() => applySingleSupplier(item.id)} className="self-start text-[11px] text-primary hover:underline">
                          {tc('splitUseSingle')}
                        </button>
                      </div>
                    );
                  }
                  const canSplit = !preselectedSupplierId && (recommendations?.get(item.id)?.allocations?.length ?? 0) > 1;
                  return (
                    <div className="max-w-[200px]">
                      <SearchableSelect
                        value={input?.supplierId ?? ''}
                        onChange={(v) => handleSupplierChange(item.id, v as string)}
                        options={candidates.map((c) => ({
                          value: c.supplierId,
                          label: `${c.supplierName} — ${formatCurrency(c.effectiveUnitCost, preferredCurrency)} [${c.availability === 'FULL' ? tc('availabilityFull') : c.availability === 'PARTIAL' ? tc('availabilityPartial', { qty: c.availableQuantity ?? 0 }) : tc('availabilityUnavailable')}]`,
                        }))}
                        placeholder={tc('awardSelectSupplier')}
                        searchPlaceholder={tc('awardSearchSupplier')}
                      />
                      {canSplit && (
                        <button type="button" onClick={() => applySuggestedSplit(item.id)} className="mt-0.5 text-[11px] text-primary hover:underline">
                          {tc('splitUseSuggested')}
                        </button>
                      )}
                    </div>
                  );
                },
              },
              {
                header: tc('awardReqAwarded'),
                id: 'rfqQty',
                cell: ({ row }) => {
                  const product = allProducts.find((p) => p.rfqItemId === row.original.id);
                  if (!product) return null;
                  const awarded = product.awardedQuantity ?? 0;
                  const remaining = product.remainingQuantity ?? product.quantity;
                  return (
                    <div className="text-right text-sm tabular-nums">
                      <span className="text-foreground font-medium">{awarded.toLocaleString()}</span>
                      <span className="text-muted-foreground"> / {product.quantity.toLocaleString()}</span>
                      {remaining > 0 && (
                          <div className="text-[11px] text-muted-foreground">{tc('awardRemaining', { remaining: remaining.toLocaleString() })}</div>
                      )}
                    </div>
                  );
                },
              },
              {
                header: tc('awardQty'),
                id: 'awardQty',
                cell: ({ row }) => splitItems[row.original.id] ? (
                  <div className="text-right text-sm tabular-nums text-foreground">
                    {linesFor(row.original.id).reduce((a, l) => a + l.quantity, 0).toLocaleString()}
                  </div>
                ) : (
                  <QtyCell
                    itemId={row.original.id}
                    allProducts={allProducts}
                    awardInputs={awardInputs}
                    maxAward={maxAward}
                    onQuantityChange={handleQuantityChange}
                    isPending={mutation.isPending}
                    tc={tc}
                  />
                ),
              },
              {
                header: tc('awardDiscount'),
                id: 'discount',
                cell: ({ row }) => {
                  const splitView = renderSplitCell(row.original.id, 'discount');
                  if (splitView !== undefined) return splitView;
                  const input = awardInputs[row.original.id];
                  const product = allProducts.find((p) => p.rfqItemId === row.original.id);
                  const offer = product?.suppliers.find((s) => s.supplierId === input?.supplierId);
                  if (!offer || !offer.discountPercent) {
                    return <span className="text-muted-foreground/30 text-sm">&mdash;</span>;
                  }
                  return <div className="text-right text-sm tabular-nums text-success">{offer.discountPercent}%</div>;
                },
              },
              {
                header: tc('awardPromo'),
                id: 'promo',
                cell: ({ row }) => {
                  const splitView = renderSplitCell(row.original.id, 'promo');
                  if (splitView !== undefined) return splitView;
                  const input = awardInputs[row.original.id];
                  const product = allProducts.find((p) => p.rfqItemId === row.original.id);
                  const offer = product?.suppliers.find((s) => s.supplierId === input?.supplierId);
                  if (!offer || !offer.promoQuantity) {
                    return <span className="text-muted-foreground/30 text-sm">&mdash;</span>;
                  }
                  return <div className="text-right text-[11px] text-muted-foreground leading-tight">{tc('promoFormat', { promoQty: offer.promoQuantity ?? 0, free: offer.freeUnits ?? 0 })}</div>;
                },
              },
              {
                header: tc('awardAvail'),
                id: 'availability',
                cell: ({ row }) => {
                  const splitView = renderSplitCell(row.original.id, 'availability');
                  if (splitView !== undefined) return splitView;
                  const input = awardInputs[row.original.id];
                  const product = allProducts.find((p) => p.rfqItemId === row.original.id);
                  const offer = product?.suppliers.find((s) => s.supplierId === input?.supplierId);
                  if (!offer) return <span className="text-muted-foreground/30 text-sm">&mdash;</span>;
                  return (
                    <StatusBadge
                      variant={offer.availability === 'FULL' ? 'success' : offer.availability === 'PARTIAL' ? 'warning' : 'destructive'}
                      label={offer.availability === 'PARTIAL' ? tc('availabilityPartial', { qty: offer.availableQuantity ?? 0 }) : tq(offer.availability === 'FULL' ? 'full' : 'unavailable')}
                      dot
                    />
                  );
                },
              },
              {
                header: tc('awardExpiry'),
                id: 'expiry',
                cell: ({ row }) => {
                  const splitView = renderSplitCell(row.original.id, 'expiry');
                  if (splitView !== undefined) return splitView;
                  const input = awardInputs[row.original.id];
                  const product = allProducts.find((p) => p.rfqItemId === row.original.id);
                  const offer = product?.suppliers.find((s) => s.supplierId === input?.supplierId);
                  if (!offer || !offer.expiryDate) return <span className="text-muted-foreground/30 text-sm">&mdash;</span>;
                  const info = getExpiryStatus(offer.expiryDate, locale);
                  return (
                    <div className={`text-right text-sm tabular-nums ${info.color}`}>
                      <span className={`inline-block w-1.5 h-1.5 rounded-full ${info.dot} mr-1 align-middle`} />
                      {info.label}
                    </div>
                  );
                },
              },
              {
                header: tc('awardEffCost'),
                id: 'unitPrice',
                cell: ({ row }) => {
                  const splitView = renderSplitCell(row.original.id, 'unitPrice');
                  if (splitView !== undefined) return splitView;
                  const input = awardInputs[row.original.id];
                  const product = allProducts.find((p) => p.rfqItemId === row.original.id);
                  const offer = product?.suppliers.find((s) => s.supplierId === input?.supplierId);
                  return (
                    <div className="text-right text-sm tabular-nums text-foreground">
                      {offer ? formatCurrency(offer.effectiveUnitCost, preferredCurrency) : <span className="text-muted-foreground/30">&mdash;</span>}
                    </div>
                  );
                },
              },
              {
                header: tc('awardTotal'),
                id: 'total',
                cell: ({ row }) => {
                  const splitView = renderSplitCell(row.original.id, 'total');
                  if (splitView !== undefined) return splitView;
                  const input = awardInputs[row.original.id];
                  const product = allProducts.find((p) => p.rfqItemId === row.original.id);
                  const offer = product?.suppliers.find((s) => s.supplierId === input?.supplierId);
                  const total = offer ? offer.effectiveUnitCost * (input?.quantity ?? 0) : 0;
                  return (
                    <div className="text-right text-sm font-semibold tabular-nums text-foreground">
                      {total > 0 ? formatCurrency(total, preferredCurrency) : <span className="text-muted-foreground/30">&mdash;</span>}
                    </div>
                  );
                },
              },
            ]}
            data={displayProducts.map((p) => ({ id: p.rfqItemId, productName: p.productName, quantity: p.quantity, specifications: p.specifications }))}
            stickyHeader={false}
          />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/30">
          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            {(() => {
              const allLines = allProducts.map((p) => linesFor(p.rfqItemId));
              const selectedIds = new Set(allLines.flat().map((l) => l.offer.supplierId));
              if (selectedIds.size === 0) return <span>{tc('awardNoSelection')}</span>;
              const totalQty = allLines.flat().reduce((s, l) => s + l.quantity, 0);
              const itemCount = allLines.filter((ls) => ls.length > 0).length;
              return (
                <>
                  <span><strong className="text-foreground">{itemCount}</strong> {tc('awardItems')}</span>
                  <span><strong className="text-foreground">{totalQty.toLocaleString()}</strong> {tc('awardTotalQty')}</span>
                  <span><strong className="text-foreground">{selectedIds.size}</strong> {selectedIds.size !== 1 ? tc('awardSuppliers') : tc('awardSupplier')}</span>
                </>
              );
            })()}
          </div>
          <div className="flex items-center gap-6">
            {(() => {
              let savings = 0;
              for (const product of allProducts) {
                for (const { offer, quantity } of linesFor(product.rfqItemId)) {
                  savings += offer.unitPrice * quantity - offer.effectiveUnitCost * quantity;
                }
              }
              return (
                <>
                  {savings > 0 && (
                    <div className="text-right">
                      <div className="text-xs text-success">{tc('awardSavings')}</div>
                      <div className="text-sm font-semibold text-success tabular-nums">-{formatCurrency(savings, preferredCurrency)}</div>
                    </div>
                  )}
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">{tc('awardEstimatedTotal')}</div>
                    <div className="text-xl font-bold text-foreground tabular-nums">{formatCurrency(totalCost, preferredCurrency)}</div>
                  </div>
                </>
              );
            })()}
            <Button onClick={handleSubmit} isLoading={mutation.isPending}>
              {tc('awardConfirm')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default QuotationComparisonPage;
