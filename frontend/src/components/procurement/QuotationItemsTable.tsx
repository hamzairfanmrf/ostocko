'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { DataTable } from '@/components/shared/DataTable';
import {
  
  
  type QuotationItem,
  type RfqItem,
  type AwardAllocation,
} from '@/types/rfq';
import { columns } from './quotation-items-columns';

interface QuotationItemsTableProps {
  items: QuotationItem[];
  rfqItemMap: Map<string, RfqItem>;
  isAcceptable: boolean;
  isRfqClosed: boolean;
  acceptMap: Map<string, AwardAllocation>;
  onAcceptChange: (id: string, value: string) => void;
}

export function QuotationItemsTable({
  items,
  rfqItemMap,
  isAcceptable,
  isRfqClosed,
  acceptMap,
  onAcceptChange,
}: QuotationItemsTableProps) {
  const t = useTranslations('procurement');

  const satisfiedRfqItemIds = useMemo(() => {
    const awarded = new Map<string, number>();
    for (const a of acceptMap.values()) {
      const rfqId = a.rfqItem.id;
      awarded.set(rfqId, (awarded.get(rfqId) ?? 0) + a.awardedQuantity);
    }
    const satisfied = new Set<string>();
    for (const [rfqId, totalAwarded] of awarded) {
      const rfqItem = rfqItemMap.get(rfqId);
      if (rfqItem && totalAwarded >= rfqItem.quantity) {
        satisfied.add(rfqId);
      }
    }
    return satisfied;
  }, [acceptMap, rfqItemMap]);

  const visibleColumns = useMemo(() => {
    if (isAcceptable && !isRfqClosed) {
      return columns;
    }
    return columns.filter(c => c.id !== 'acceptQty');
  }, [isAcceptable, isRfqClosed]);

  const mobileColumnIds = useMemo(() => {
    return visibleColumns.map(c => {
      const key = 'accessorKey' in c ? c.accessorKey as string : undefined;
      return key ?? c.id ?? '';
    });
  }, [visibleColumns]);

  return (
    <DataTable
      columns={visibleColumns}
      data={items}
      meta={{ rfqItemMap, acceptMap, onAcceptChange, t, satisfiedRfqItemIds } as Record<string, unknown>}
      mobileColumns={mobileColumnIds}
      mobileBreakpoint="lg"
    />
  );
}
