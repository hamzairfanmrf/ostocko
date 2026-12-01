// @ts-nocheck
'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import type { ColumnDef } from '@tanstack/react-table';
import { useBillingFeatures } from '@/hooks';
import { FeatureFormSheet } from '@/components/billing/FeatureFormSheet';
import { ListChecks } from 'lucide-react';
import type { Feature } from '@/types/billing';

export default function AdminBillingFeaturesPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const { data: features = [], isLoading } = useBillingFeatures();

  const [editing, setEditing] = useState<Feature | null>(null);



  const columns: ColumnDef<Feature>[] = [
    {
      id: 'name',
      header: t('featureNameColumn') as string,
      cell: ({ row }) => (
        <div>
          <span className="text-sm font-medium text-foreground">
            {row.original.name}
          </span>
          {row.original.description && (
            <p className="text-xs text-muted-foreground max-w-96">
              {row.original.description}
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'key',
      header: t('featureKeyColumn') as string,
      cell: ({ row }) => (
        <span className="text-sm font-mono text-muted-foreground">
          {row.original.key}
        </span>
      ),
    },
    {
      id: 'supportsLimit',
      header: t('featureSupportsLimitColumn') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.supportsLimit ? t('yesLabel') : t('noLabel')}
        </span>
      ),
    },

    {
      accessorKey: 'status',
      header: t('featureStatusColumn') as string,
      cell: ({ row }) => (
        <StatusBadge
          variant={row.original.status === 'ACTIVE' ? 'success' : 'muted'}
          label={row.original.status.toLowerCase()}
          dot
        />
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={t('featuresTitle')}
        description={t('featuresDesc')}
        backHref="/admin/billing"
        breadcrumb={[
          { label: t('title'), href: '/admin' },
          { label: t('billing'), href: '/admin/billing' },
          { label: t('featuresTitle') },
        ]}
      />

      <DataTable
        columns={columns}
        data={features}
        isLoading={isLoading}
        mobileView="cards"
        mobileColumns={['name', 'key', 'supportsLimit', 'status']}
        getRowActions={(feature) => [
          {
            label: (tCommon('edit') ?? 'Edit') as string,
            onClick: () => setEditing(feature),
          },
        ]}
        emptyState={
          <EmptyState
            icon={ListChecks}
            title={t('noRegistryFeatures')}
            description={t('noRegistryFeaturesDesc')}
          />
        }
      />

      <FeatureFormSheet
        isOpen={!!editing}
        feature={editing}
        onClose={() => setEditing(null)}
      />
    </PageContainer>
  );
}
