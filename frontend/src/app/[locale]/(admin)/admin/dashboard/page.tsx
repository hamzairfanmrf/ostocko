'use client';

import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardHeader, CardContent } from '@/components/shared/Card';
import { LineChart, BarChart, AreaChart } from '@/components/shared/charts';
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
import { useAdminDashboardStats } from '@/hooks/useDashboard';
import { useFormatters } from '@/hooks/useFormatters';

const ACTIVITY_ICONS = {
  success: { icon: CheckCircle2, variant: 'success' as const },
  warning: { icon: AlertTriangle, variant: 'warning' as const },
  destructive: { icon: XCircle, variant: 'destructive' as const },
  info: { icon: ScrollText, variant: 'info' as const },
  muted: { icon: Activity, variant: 'muted' as const },
};

export default function AdminDashboardPage() {
  const tAdmin = useTranslations('admin');
  const t = useTranslations('dashboard');
  const { data: stats, isLoading, isError } = useAdminDashboardStats();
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

  const { kpis, revenueTrend, tenantGrowth, orderVolumeTrend, topProducts = [], pharmaciesByCountryTrend = [], suppliersByCountryTrend = [], recentActivity, currency } = stats as NonNullable<typeof stats>;

  const hasRevenue = revenueTrend.some((entry: { revenue: number }) => entry.revenue > 0);
  const hasTenantGrowth = tenantGrowth.some(
    (entry: { pharmacies: number; suppliers: number }) => entry.pharmacies > 0 || entry.suppliers > 0,
  );
  const hasOrders = orderVolumeTrend.some((entry: { orders: number }) => entry.orders > 0);
  const hasActivities = recentActivity.length > 0;

  return (
    <PageContainer>
      <PageHeader
        title={tAdmin('dashboard')}
        description={tAdmin('dashboardDesc')}
        breadcrumb={[{ label: tAdmin('title'), href: '/admin' }, { label: tAdmin('dashboard') }]}
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[
          {
            label: tAdmin('totalPharmacies'),
            value: formatNumber(kpis.totalPharmacies),
            change: kpis.totalPharmaciesChange,
          },
          {
            label: tAdmin('totalSuppliers'),
            value: formatNumber(kpis.totalSuppliers),
            change: kpis.totalSuppliersChange,
          },
          {
            label: tAdmin('totalOrders'),
            value: formatNumber(kpis.ordersThisMonth),
            change: kpis.ordersThisMonthChange,
          },
          {
            label: tAdmin('monthlyVolume'),
            value: formatCurrency(kpis.monthlyRevenue, currency),
            currencyValue: kpis.monthlyRevenue,
            currency: currency,
            change: kpis.monthlyRevenueChange,
          },
        ].map((stat) => {
          return (
            <div key={stat.label} className="bg-card rounded-card p-6 space-y-2">
              <p className="text-sm text-muted-foreground font-medium">
                {stat.label}
              </p>
              {stat.currencyValue !== undefined ? (
                <CurrencyValue
                  value={stat.currencyValue}
                  originalCurrency={stat.currency}
                  className="font-display text-4xl font-bold text-foreground leading-tight"
                />
              ) : (
                <p className="font-display text-4xl font-bold text-foreground leading-tight">
                  {stat.value}
                </p>
              )}
              <TrendChange change={stat.change} className="text-xs" />
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Procurement Volume */}
        <Card>
          <CardHeader
            title={tAdmin('procurementVolume')}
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

        {/* Orders Processed */}
        <Card>
          <CardHeader
            title={tAdmin('ordersProcessed')}
            subtitle={t('last12Months')}
          />
          <CardContent className="px-2 py-4">
            {hasOrders ? (
              <LineChart
                data={orderVolumeTrend}
                xKey="month"
                lines={[{ key: 'orders', color: 'var(--color-chart-2)', name: tAdmin('orders') }]}
                height={250}
                tooltipFormatter={(value) => `${formatNumber(Number(value))} ${tAdmin('orders').toLowerCase()}`}
              />
            ) : (
              <EmptyState
                icon={BarChart3}
                title={tAdmin('noOrdersTitle')}
                description={tAdmin('noOrdersDesc')}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tenant Growth (full width) */}
      <Card className="mb-8">
        <CardHeader
          title={tAdmin('tenantGrowth')}
          subtitle={t('last12Months')}
        />
        <CardContent className="px-2 py-4">
          {hasTenantGrowth ? (
            <BarChart
              data={tenantGrowth}
              xKey="month"
              bars={[
                { key: 'pharmacies', color: 'var(--color-chart-1)', name: tAdmin('pharmacies') },
                { key: 'suppliers', color: 'var(--color-chart-2)', name: tAdmin('suppliers') },
              ]}
              height={280}
              showLegend
            />
          ) : (
            <EmptyState
              icon={Building2}
              title={tAdmin('noTenantTitle')}
              description={tAdmin('noTenantDesc')}
            />
          )}
        </CardContent>
      </Card>

      {/* Tenant Demographics by Country */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <Card>
          <CardHeader
            title={tAdmin('pharmaciesByCountry')}
            subtitle={tAdmin('pharmaciesByCountryDesc')}
          />
          <CardContent className="px-2 py-4">
            {pharmaciesByCountryTrend.length > 0 ? (
              <BarChart
                data={pharmaciesByCountryTrend}
                xKey="country"
                bars={[
                  { key: 'count', color: 'var(--color-chart-1)', name: tAdmin('pharmacies') },
                ]}
                height={280}
                layout="horizontal"
                yAxisFormatter={(value) => formatNumber(value)}
                tooltipFormatter={(value) => formatNumber(value)}
              />
            ) : (
              <EmptyState
                icon={Building2}
                title={tAdmin('noTenantTitle')}
                description={tAdmin('noTenantDesc')}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title={tAdmin('suppliersByCountry')}
            subtitle={tAdmin('suppliersByCountryDesc')}
          />
          <CardContent className="px-2 py-4">
            {suppliersByCountryTrend.length > 0 ? (
              <BarChart
                data={suppliersByCountryTrend}
                xKey="country"
                bars={[
                  { key: 'count', color: 'var(--color-chart-2)', name: tAdmin('suppliers') },
                ]}
                height={280}
                layout="horizontal"
                yAxisFormatter={(value) => formatNumber(value)}
                tooltipFormatter={(value) => formatNumber(value)}
              />
            ) : (
              <EmptyState
                icon={Building2}
                title={tAdmin('noTenantTitle')}
                description={tAdmin('noTenantDesc')}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Sold Products + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <Card>
          <CardHeader
            title={tAdmin('topProducts')}
            subtitle={tAdmin('topProductsDesc')}
          />
          <CardContent className="px-2 py-4">
            {topProducts.length > 0 ? (
              <BarChart
                data={topProducts}
                xKey="name"
                bars={[
                  { key: 'count', color: 'var(--color-chart-3)', name: tAdmin('unitsSold') },
                ]}
                height={280}
                layout="horizontal"
                yAxisFormatter={(value) => formatNumber(value)}
                tooltipFormatter={(value) => formatNumber(value)}
              />
            ) : (
              <EmptyState
                icon={Package}
                title={tAdmin('noProductsTitle')}
                description={tAdmin('noProductsDesc')}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title={tAdmin('recentActivity')} />
          <CardContent className="pt-4">
            {hasActivities ? (
              recentActivity.map((activity: { id: string; type: string; title: string; description: string; timestamp: string }, index: number) => {
                const config = ACTIVITY_ICONS[activity.type as keyof typeof ACTIVITY_ICONS] ?? ACTIVITY_ICONS.muted;
                return (
                  <ActivityItem
                    key={activity.id}
                    icon={config.icon}
                    iconVariant={config.variant}
                    title={activity.title}
                    description={activity.description}
                    timestamp={new Date(activity.timestamp)}
                    isLast={index === recentActivity.length - 1}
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
    </PageContainer>
  );
}