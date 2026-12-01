'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { useSuppliers } from '@/hooks/useSuppliers';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { SectionTable } from '@/components/shared/SectionTable';
import type { ColumnDef } from '@tanstack/react-table';
import type { RfqFormData } from '@/schemas/rfq';
import type { CatalogMapping } from './CatalogMappingSheet';
import type { Supplier } from '@/hooks/useSuppliers';
import { formatCurrency } from '@/lib/utils';
import { getRfqItemColumns } from './rfq-review-columns';

interface RfqReviewStepProps {
  data: RfqFormData;
  selectedSupplierIds: string[];
  externalSupplierIds?: string[];
  catalogMappings?: CatalogMapping[];
}

export function RfqReviewStep({ 
  data, 
  selectedSupplierIds,
  externalSupplierIds = [],
  catalogMappings = [],
}: RfqReviewStepProps) {
  const t = useTranslations('procurement');
  const tCommon = useTranslations('common');
  const { data: allSuppliers } = useSuppliers();


  const selectedSuppliers = allSuppliers?.filter((s) =>
    selectedSupplierIds.includes(s.id),
  );

  const selectedExternalSuppliers = allSuppliers?.filter((s) =>
    externalSupplierIds.includes(s.id),
  );

  const totalSuppliers = selectedSupplierIds.length + externalSupplierIds.length;

  const combinedSuppliers = useMemo(() => {
    const platform = (selectedSuppliers ?? []).map((s) => ({
      ...s,
      _type: 'Platform' as const,
      _mappedCount: 0,
    }));
    const external = (selectedExternalSuppliers ?? []).map((s) => {
      const mapping = catalogMappings.find((m) => m.externalSupplierId === s.id);
      return {
        ...s,
        _type: 'External' as const,
        _mappedCount: mapping?.mappedItems.length ?? 0,
      };
    });
    return [...platform, ...external];
  }, [selectedSuppliers, selectedExternalSuppliers, catalogMappings]);



  const rfqItemColumns = useMemo(() => getRfqItemColumns(t as unknown as (key: string) => string), [t]);

  const reviewSupplierColumns: ColumnDef<Supplier & { _type: string; _mappedCount: number }>[] = [
    {
      accessorKey: 'name',
      header: t('supplierName'),
      cell: ({ row }) => (
        <span className="text-sm font-medium text-foreground">{row.original.name}</span>
      ),
    },
    {
      id: 'type',
      header: tCommon('status'),
      cell: ({ row }) => (
        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
          {row.original._type}
        </span>
      ),
    },
    {
      accessorKey: 'email',
      header: tCommon('email'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.email}</span>
      ),
    },
    {
      id: 'location',
      header: t('location'),
      cell: ({ row }) => {
        const s = row.original;
        return (
          <span className="text-muted-foreground">
            {[s.city, s.country].filter(Boolean).join(', ') || '\u2014'}
          </span>
        );
      },
    },
    {
      id: 'mappedItems',
      header: t('catalogMappings'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original._mappedCount > 0 ? `${row.original._mappedCount} item${row.original._mappedCount !== 1 ? 's' : ''}` : '\u2014'}
        </span>
      ),
    },
  ];

  interface CatalogMappingRow {
    supplierName: string;
    rfqItemName: string;
    catalogProductName: string;
    unitPrice: number;
    discountPercent: number | null | undefined;
    manufacturer: string | null | undefined;
    currency?: string | null;
  }

  const mappingRows = useMemo(() => {
    const rows: CatalogMappingRow[] = [];
    for (const mapping of catalogMappings) {
      for (const item of mapping.mappedItems) {
        rows.push({
          supplierName: mapping.externalSupplierName,
          rfqItemName: item.rfqItemName,
          catalogProductName: item.catalogProductName,
          unitPrice: item.unitPrice,
          discountPercent: item.discountPercent,
          manufacturer: item.manufacturer,
          currency: item.currency,
        });
      }
    }
    return rows;
  }, [catalogMappings]);



  const mappingColumns: ColumnDef<CatalogMappingRow>[] = [
    {
      accessorKey: 'supplierName',
      header: t('supplierName'),
      cell: ({ row }) => (
        <span className="text-sm font-medium text-foreground">{row.original.supplierName}</span>
      ),
    },
    {
      accessorKey: 'rfqItemName',
      header: t('rfqItem'),
    },
    {
      accessorKey: 'catalogProductName',
      header: t('catalogProduct'),
      cell: ({ row }) => (
        <div>
          <span className="text-foreground">{row.original.catalogProductName}</span>
          {row.original.manufacturer && (
            <p className="text-xs text-muted-foreground mt-0.5">{row.original.manufacturer}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'unitPrice',
      header: t('unitPrice'),
      cell: ({ row }) => (
        <span className="text-foreground">{formatCurrency(row.original.unitPrice ?? 0, row.original.currency)}</span>
      ),
    },
    {
      accessorKey: 'discountPercent',
      header: t('discount'),
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.discountPercent ? `${row.original.discountPercent}%` : '\u2014'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* RFQ Details — stays as a Card since it's field-based, not a table */}
      <Card>
        <CardHeader title={t('rfqDetails')} />
        <CardContent className="space-y-3">
          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('titleLabel')}
            </span>
            <p className="text-sm text-foreground mt-0.5">{data.title || '\u2014'}</p>
          </div>
          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              {tCommon('description')}
            </span>
            <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">
              {data.description || '\u2014'}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            <div>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                {t('responseDeadline')}
              </span>
              <p className="text-sm text-foreground mt-0.5">{data.deadline || '\u2014'}</p>
            </div>
            <div>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                {t('requiredDeliveryDate')}
              </span>
              <p className="text-sm text-foreground mt-0.5">{data.requiredDeliveryDate || '\u2014'}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Line Items */}
      <SectionTable
        title={t('lineItems')}
        count={data.items.length}
        columns={rfqItemColumns}
        data={data.items}
        emptyState={
          <p className="py-6 text-center text-sm text-muted-foreground">{t('noItemsAddedYet')}</p>
        }
      />

      {/* Target Suppliers */}
      <SectionTable
        title={t('suppliersStep')}
        count={totalSuppliers}
        columns={reviewSupplierColumns}
        data={combinedSuppliers}
        searchable
        searchPlaceholder={t('searchPlaceholder')}
        searchKeys={['name', 'email'] as (keyof typeof combinedSuppliers[0])[]}
        emptyState={
          totalSuppliers === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('noSuppliersSelectedDraft')}
            </p>
          ) : undefined
        }
      />

      {/* Catalog Mappings */}
      {catalogMappings.length > 0 && (
        <SectionTable
          title={t('catalogMappings')}
          count={catalogMappings.reduce((acc, m) => acc + m.mappedItems.length, 0)}
          subtitle={t('productMappingsFromExternal')}
          columns={mappingColumns}
          data={mappingRows}
          searchable
          searchPlaceholder={t('searchMappings')}
          searchKeys={['supplierName', 'rfqItemName', 'catalogProductName'] as (keyof CatalogMappingRow)[]}
        />
      )}
    </div>
  );
}
