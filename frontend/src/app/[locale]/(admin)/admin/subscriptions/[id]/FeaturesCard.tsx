import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { type ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, XCircle, ListChecks } from 'lucide-react';

interface Feature {
  planId: string;
  featureId: string;
  enabled: boolean;
  limitType: 'BOOLEAN' | 'COUNT' | 'UNLIMITED';
  limit: number | null;
  usage: number | null;
  limitReached: boolean;
  feature: {
    id: string;
    key: string;
    name: string;
    description: string | null;
    status: string;
  };
}

interface FeaturesCardProps {
  features: Feature[];
  organizationId: string;
  t: (key: string) => string;
  tCommon: (key: string) => string;
}

export function FeaturesCard({ features, t, tCommon }: FeaturesCardProps) {
  const columns: ColumnDef<Feature>[] = [
    {
      accessorKey: 'feature.name',
      header: () => t('featureColumn') as React.ReactNode,
      cell: ({ row }) => (
        <div>
          <div className="text-sm font-medium text-foreground">
            {row.original.feature.name}
          </div>
          {row.original.feature.description && (
            <div className="text-xs text-muted-foreground mt-0.5">
              {row.original.feature.description}
            </div>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'enabled',
      header: () => tCommon('status') as React.ReactNode,
      cell: ({ row }) => {
        return (
          <div className="flex items-center gap-1.5">
            {row.original.enabled ? (
              <>
                <CheckCircle2 size={14} className="text-success" />
                <span className="text-sm text-foreground">{t('enabled')}</span>
              </>
            ) : (
              <>
                <XCircle size={14} className="text-muted-foreground" />
                <span className="text-sm text-muted-foreground">{t('disabled')}</span>
              </>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'limit',
      header: () => t('limitColumn') as React.ReactNode,
      cell: ({ row }) => {
        const feature = row.original;
        if (feature.limitType !== 'COUNT' || feature.limit === null) {
          return <span className="text-sm text-muted-foreground">—</span>;
        }
        return (
          <span className="text-sm text-foreground tabular-nums">
            {feature.limit.toLocaleString()}
          </span>
        );
      },
    },
    {
      accessorKey: 'usage',
      header: () => t('usageColumn') as React.ReactNode,
      cell: ({ row }) => {
        const feature = row.original;
        if (feature.limitType !== 'COUNT' || feature.usage === null) {
          return <span className="text-sm text-muted-foreground">—</span>;
        }
        const limit = feature.limit ?? 0;
        const over = limit > 0 && feature.usage >= limit;
        return (
          <span
            className={`text-sm tabular-nums ${
              over ? 'text-destructive font-medium' : 'text-foreground'
            }`}
          >
            {feature.usage.toLocaleString()}
            {over && ' / limit'}
          </span>
        );
      },
    },
  ];

  return (
    <Card>
      <CardHeader title={t('featuresAndUsage')} />
      <CardContent>
        <DataTable
          columns={columns}
          data={features}
          isLoading={false}
          meta={{ t, tCommon }}
          emptyState={
            <EmptyState
              icon={ListChecks}
              title={t('noFeatures')}
              description={t('noFeaturesDesc')}
              compact
            />
          }
        />
      </CardContent>
    </Card>
  );
}