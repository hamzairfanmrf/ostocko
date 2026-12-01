'use client';

import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardHeader, CardContent } from '@/components/shared/Card';
import { BarChart, AreaChart } from '@/components/shared/charts';
import { ActivityItem } from '@/components/shared/ActivityItem';
import { DashboardSkeleton } from '@/components/shared/skeletons';
import { EmptyState } from '@/components/shared/EmptyState';
import { TrendChange } from '@/components/shared/TrendChange';
import { CurrencyValue } from '@/components/shared/CurrencyValue';
import {
  TrendingUp,
  CheckCircle2,
  ScrollText,
  AlertTriangle,
  XCircle,
  Activity,
  Building2,
  BarChart3,
  Package,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSupplierDashboardStats } from '@/hooks/useDashboard';
import { useFormatters } from '@/hooks/useFormatters';

const ACTIVITY_ICONS = {
  success: { icon: CheckCircle2, variant: 'success' as const },
  warning: { icon: AlertTriangle, variant: 'warning' as const },
  destructive: { icon: XCircle, variant: 'destructive' as const },
  info: { icon: ScrollText, variant: 'info' as const },
  muted: { icon: Activity, variant: 'muted' as const },
};

export default function SupplierDashboard() {
  const t = useTranslations('dashboard');
  const { data: stats, isLoading, isError } = useSupplierDashboardStats();
  const { formatCurrency, formatCompactCurrency, formatNumber } = useFormatters();

  if (isLoading || !stats) return <DashboardSkeleton />;

  if (isError) {
    return (
      <PageContainer>
        <EmptyState
          icon={Activity}
          title={t('loadError')}
          description={t('loadErrorDesc')}
        />
      </PageContainer>
    );
  }

  const { kpis, revenueTrend, quotationActivity = [], topPharmacies, topSoldProducts = [], activities, performance, currency } = stats;

  const hasRevenue = revenueTrend.some((entry) => entry.revenue > 0);
  const hasActivity = quotationActivity.some(
    (entry) => entry.submitted > 0 || entry.won > 0,
  );
  const hasTopPharmacies = topPharmacies.length > 0;
  const hasTopSoldProducts = topSoldProducts.length > 0;
  const hasActivities = activities.length > 0;

  return (
    <PageContainer>
      <PageHeader
        title={t('supplierDashboard')}
        description={t('supplierDashboardDesc')}
        breadcrumb={[{ label: t('welcome') }]}
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 mb-6 sm:mb-8">
        {[
          {
            label: t('totalQuotations'),
            value: formatNumber(kpis.totalQuotations),
            change: kpis.totalQuotationsChange,
          },
          {
            label: t('winRate'),
            value: `${formatNumber(kpis.winRate)}%`,
            change: kpis.winRateChange,
          },
          {
            label: t('pendingRfqs'),
            value: formatNumber(performance.pendingRfqs),
            change: t('actionRequired'),
          },
          {
            label: t('monthlyRevenue'),
            value: formatCurrency(kpis.monthlyRevenue, currency),
            currencyValue: kpis.monthlyRevenue,
            currency: currency,
            change: kpis.monthlyRevenueChange,
          },
        ].map((stat) => {
          return (
            <div key={stat.label} className="bg-card rounded-card p-4 sm:p-6 space-y-1.5 sm:space-y-2">
              <p
                className="text-xs sm:text-sm text-muted-foreground font-medium leading-snug"
              >
                {stat.label}
              </p>
              {stat.currencyValue !== undefined ? (
                <CurrencyValue
                  value={stat.currencyValue}
                  originalCurrency={stat.currency}
                  className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground leading-tight"
                />
              ) : (
                <p
                  className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground leading-tight"
                >
                  {stat.value}
                </p>
              )}
              <TrendChange change={stat.change} className="text-xs" />
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 mb-6 sm:mb-8">
        {/* Revenue Growth */}
        <Card>
          <CardHeader
            title={t('revenueGrowth')}
            subtitle={t('last12Months')}
          />
          <CardContent className="px-2 py-4">
            {hasRevenue ? (
              <AreaChart
                data={revenueTrend}
                xKey="month"
                areas={[{ key: 'revenue', color: 'var(--color-chart-1)', name: t('monthlyRevenue') }]}
                height={250}
                yAxisFormatter={(value) => formatCompactCurrency(Number(value), currency)}
                tooltipFormatter={(value) => formatCurrency(Number(value), currency)}
              />
            ) : (
              <EmptyState
                icon={TrendingUp}
                title={t('noRevenueTitle')}
                description={t('noRevenueDesc')}
              />
            )}
          </CardContent>
        </Card>

        {/* Top Sold Products */}
        <Card>
          <CardHeader
            title={t('topSoldProducts')}
            subtitle={t('byUnitVolume')}
          />
          <CardContent className="px-2 py-4">
            {hasTopSoldProducts ? (
              <BarChart
                data={topSoldProducts}
                xKey="name"
                bars={[{ key: 'count', color: 'var(--color-chart-2)', name: t('totalQuotations') }]}
                height={250}
                layout="horizontal"
              />
            ) : (
              <EmptyState
                icon={Package}
                title={t('noTopProductsTitle')}
                description={t('noTopProductsDesc')}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pharmacy Engagement & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Pharmacy Engagement */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader
              title={t('topPharmacyPartners')}
              subtitle={t('byOrderVolume')}
            />
            <CardContent className="px-2 py-4">
              {hasTopPharmacies ? (
                <BarChart
                  data={topPharmacies}
                  xKey="pharmacy"
                  bars={[{ key: 'orders', color: 'var(--color-chart-2)', name: t('totalQuotations') }]}
                  height={250}
                  layout="horizontal"
                />
              ) : (
                <EmptyState
                  icon={Building2}
                  title={t('noTopPharmaciesTitle')}
                  description={t('noTopPharmaciesDesc')}
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Activity */}
        <Card>
          <CardHeader
            title={t('recentActivityTitle')}
            subtitle={t('recentActivitySubtitle')}
          />
          <CardContent className="pt-4">
            {hasActivities ? (
              activities.map((activity, index) => {
                const config = ACTIVITY_ICONS[activity.type as keyof typeof ACTIVITY_ICONS] ?? ACTIVITY_ICONS.muted;
                return (
                  <ActivityItem
                    key={activity.id}
                    icon={config.icon}
                    iconVariant={config.variant}
                    title={activity.title}
                    description={activity.description}
                    timestamp={new Date(activity.timestamp)}
                    isLast={index === activities.length - 1}
                  />
                );
              })
            ) : (
              <EmptyState
                icon={Activity}
                title={t('noActivityTitle')}
                description={t('noActivityDesc')}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quotation Activity (full width) */}
      <Card>
        <CardHeader
          title={t('quotationActivity')}
          subtitle={t('monthlyActivity')}
        />
        <CardContent className="px-2 py-4">
          {hasActivity ? (
            <BarChart
              data={quotationActivity}
              xKey="month"
              bars={[
                { key: 'submitted', color: 'var(--color-chart-2)', name: t('submitted') },
                { key: 'won', color: 'var(--color-chart-1)', name: t('won') },
              ]}
              height={280}
              showLegend
            />
          ) : (
            <EmptyState
              icon={BarChart3}
              title={t('noQuotationStatusTitle')}
              description={t('noQuotationStatusDesc')}
            />
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}