'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ShoppingCart, ExternalLink, Package } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { SectionTable } from '@/components/shared/SectionTable';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { RfqDetailSkeleton } from '@/components/shared/skeletons';
import { Button } from '@/components/shared/Button';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { ROUTES } from '@/constants/routes';
import { usePurchaseOrder } from '@/hooks/usePurchaseOrders';
import {
  PURCHASE_ORDER_STATUS_LABELS,
  PURCHASE_ORDER_STATUS_VARIANTS,
  type PurchaseOrderStatus,
} from '@/types/purchase-order';
import { formatCurrency } from '@/lib/utils';
import { purchaseOrderItemColumns } from './columns';

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string | undefined;
  const t = useTranslations('purchaseOrders');

  const { data: po, isLoading, isError, refetch } = usePurchaseOrder(id);
  const [itemSearch, setItemSearch] = useState('');

  const columns = purchaseOrderItemColumns;

  if (isLoading) return <RfqDetailSkeleton />;

  if (isError || !po) {
    return (
      <PageContainer>
        <PageHeader
          title={t('title')}
          backHref={ROUTES.PURCHASE_ORDERS}
          breadcrumb={[
            { label: t('purchaseOrders'), href: ROUTES.PURCHASE_ORDERS },
            { label: t('detail') },
          ]}
        />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ShoppingCart className="text-destructive mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('failedToLoadTitle')}</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            {t('failedToLoadDesc')}
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            {t('retry')}
          </Button>
        </div>
      </PageContainer>
    );
  }

  const grandTotal = po.items.reduce((sum, item) => {
    const discount = item.quotationItem?.discountPercent ?? 0;
    return sum + item.unitPrice * (1 - discount / 100) * item.quantity;
  }, 0);

  const createdByName = po.createdBy ? `${po.createdBy.firstName} ${po.createdBy.lastName}`.trim() : '—';

  const filteredItems = itemSearch
    ? po.items.filter((item) =>
        (item.rfqItem?.productName ?? '').toLowerCase().includes(itemSearch.toLowerCase()),
      )
    : po.items;

  const itemsSummary = po.items.length > 0
    ? po.items.slice(0, 2).map((i) => i.rfqItem?.productName ?? '—').join(', ') +
      (po.items.length > 2 ? ` +${po.items.length - 2} ${t('items')?.toLowerCase() ?? 'items'}` : '')
    : `0 ${t('items')?.toLowerCase() ?? 'items'}`;

  return (
    <PageContainer>
      <PageHeader
        title={po.poNumber}
        backHref={ROUTES.PURCHASE_ORDERS}
        breadcrumb={[
          { label: t('purchaseOrders'), href: ROUTES.PURCHASE_ORDERS },
          { label: po.poNumber },
        ]}
      />

      <div className="space-y-6">
        <Card>
          <CardHeader
            title={t('orderDetails')}
            action={
              <StatusBadge
                variant={PURCHASE_ORDER_STATUS_VARIANTS[po.status as PurchaseOrderStatus] ?? 'muted'}
                label={PURCHASE_ORDER_STATUS_LABELS[po.status as PurchaseOrderStatus] ?? po.status}
                dot
              />
            }
          />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
              <div className="sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('supplier')}
                </span>
    <p className="text-sm text-foreground mt-0.5">
      <OrgIdentityPopover
        orgId={po.supplierOrg?.id}
        name={po.supplierOrg?.name}
      >
        <span>{po.supplierOrg?.name ?? po.externalSupplier?.name ?? '—'}</span>
      </OrgIdentityPopover>
    </p>
    <p className="text-xs text-muted-foreground">{po.supplierOrg?.email ?? po.externalSupplier?.email ?? '—'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('rfq')}
                </span>
                <p className="text-sm text-foreground mt-0.5">{po.rfq?.rfqNumber ?? '—'}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('created')}
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {new Date(po.createdAt).toLocaleDateString()}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('createdBy')}
                </span>
                <p className="text-sm text-foreground mt-0.5">{createdByName}</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('items')}
                </span>
                <p className="text-sm text-foreground mt-0.5 truncate">{itemsSummary}</p>
              </div>
              <div className="sm:col-span-2 border-t pt-4 mt-1">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('rfqDetails')}
                </span>
                <p className="text-sm text-foreground mt-0.5 font-medium">{po.rfq?.title ?? '—'}</p>
                {po.rfq?.description && (
                  <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed whitespace-pre-line">
                    {po.rfq.description}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <SectionTable card
          title={t('orderItems')}
          count={po.items.length}
          columns={columns}
          data={filteredItems}
          meta={{ t }}
          mobileView="cards"
          mobileColumns={['product', 'qty', 'unitPrice', 'lineTotal']}
          hasActiveFilters={Boolean(itemSearch)}
          onClearFilters={() => setItemSearch('')}
          emptyState={
            <EmptyState icon={Package} title={t('noItemsAddedYet')} description={t('noItemsDesc')} compact />
          }
          headerAction={
            <SearchInput
              value={itemSearch}
              onChange={setItemSearch}
              placeholder={t('searchItemsPlaceholder')}
              className="max-w-xs"
            />
          }
          footer={
            <div className="flex items-center justify-end gap-0 divide-x divide-border border-t bg-muted/40">
              <div className="px-6 py-4 text-right">
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-0.5">{t('subtotal')}</p>
                <p className="text-sm font-semibold text-foreground font-mono">
                  {formatCurrency(
                    po.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
                    po.items[0]?.currency,
                  )}
                </p>
              </div>
              {po.items.some((i) => (i.quotationItem?.discountPercent ?? 0) > 0) && (
                <div className="px-6 py-4 text-right">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-0.5">{t('savings')}</p>
                  <p className="text-sm font-semibold text-success font-mono">
                    -{formatCurrency(
                      po.items.reduce((sum, item) => {
                        const d = item.quotationItem?.discountPercent ?? 0;
                        return sum + item.unitPrice * (d / 100) * item.quantity;
                      }, 0),
                      po.items[0]?.currency,
                    )}
                  </p>
                </div>
              )}
              <div className="px-8 py-4 text-right bg-primary/5">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-0.5">
                  {t('grandTotal')}
                </p>
                <p className="text-2xl font-bold text-foreground font-mono tracking-tight">
                  {formatCurrency(grandTotal, po.items[0]?.currency)}
                </p>
              </div>
            </div>
          }
        />

        {/* Source RFQ — subtle link */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>{t('createdFromRfq')}</span>
          <button
            onClick={() => router.push(ROUTES.PROCUREMENT_DETAIL(po.rfqId))}
            className="inline-flex items-center gap-1 text-primary underline underline-offset-2 hover:opacity-80 transition-opacity"
          >
            {po.rfq.rfqNumber}
            <ExternalLink size={12} />
          </button>
          <span className="text-muted-foreground">— {po.rfq.title}</span>
        </div>
      </div>
    </PageContainer>
  );
}
