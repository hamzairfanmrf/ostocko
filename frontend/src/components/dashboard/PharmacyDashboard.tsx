'use client';

import React from 'react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardHeader, CardContent } from '@/components/shared/Card';
import { BarChart, AreaChart } from '@/components/shared/charts';
import { ActivityItem } from '@/components/shared/ActivityItem';
import { DashboardSkeleton } from '@/components/shared/skeletons';
import { EmptyState } from '@/components/shared/EmptyState';
import { TrendChange } from '@/components/shared/TrendChange';
import { CurrencyValue } from '@/components/shared/CurrencyValue';
import { FileText, Activity, Wallet, TrendingDown, Package, Building2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePharmacyDashboardStats } from '@/hooks/useDashboard';
import { useFormatters } from '@/hooks/useFormatters';

export default function PharmacyDashboard() {
  const t = useTranslations('dashboard');
  const { data: stats, isLoading, isError } = usePharmacyDashboardStats();
  const { formatCurrency, formatNumber, formatCompactCurrency } = useFormatters();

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

  const { kpis, costSavingsTrend, spendingTrend = [], topProducts, topSuppliers, activities, currency } = stats;

  const hasSpending = spendingTrend.some((entry) => entry.spent > 0 || entry.rfqs > 0);
  const hasSavings = costSavingsTrend.some((entry) => entry.savings > 0);
  const hasTopProducts = topProducts.length > 0;
  const hasTopSuppliers = topSuppliers.length > 0;

  return (
    <PageContainer>
      <PageHeader
        title={t('procurementDashboard')}
        description={t('procurementDashboardDesc')}
        breadcrumb={[{ label: t('welcome') }]}
      />

      {/* Top 4 KPI Cards (Restored to exact original UI style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 mb-6 sm:mb-8">
        {[
          {
            label: t('totalRequests'),
            value: formatNumber(kpis.totalRfqs),
            change: kpis.totalRfqsChange || t('vsLastMonthIncrease', { value: '23.5%' }),
          },
          {
            label: t('totalSavings'),
            value: formatCurrency(kpis.totalSavings, currency),
            currencyValue: kpis.totalSavings,
            currency: currency,
            change: kpis.totalSavingsChange || t('vsLastMonthIncrease', { value: '15.2%' }),
          },
          {
            label: t('pendingPOs'),
            value: formatNumber(kpis.pendingPos),
            change: kpis.pendingPosChange || t('awaitingFulfillment'),
          },
          {
            label: t('quotationsCardTitle'),
            value: formatNumber(kpis.quotations),
            change: kpis.quotationsChange || t('activeSupplierOffers'),
          },
        ].map((stat) => {
          return (
            <div key={stat.label} className="bg-card rounded-card p-4 sm:p-6 space-y-1.5 sm:space-y-2">
              <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-snug">
                {stat.label}
              </p>
              {stat.currencyValue !== undefined ? (
                <CurrencyValue
                  value={stat.currencyValue}
                  originalCurrency={stat.currency}
                  className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground leading-tight"
                />
              ) : (
                <p className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground leading-tight">
                  {stat.value}
                </p>
              )}
              <TrendChange change={stat.change} className="text-xs" />
            </div>
          );
        })}
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 mb-6 sm:mb-8">
        {/* Cost Savings Trend (Yearly) */}
        <Card>
          <CardHeader
            title={t('costSavingsTrend')}
            subtitle={t('last12Months')}
          />
          <CardContent className="px-2 py-4">
            {hasSavings ? (
              <AreaChart
                data={costSavingsTrend}
                xKey="month"
                areas={[{ key: 'savings', color: 'var(--color-chart-1)', name: t('savings') }]}
                height={260}
                yAxisFormatter={(value) => formatCompactCurrency(Number(value), currency)}
                tooltipFormatter={(value) => formatCurrency(value, currency)}
              />
            ) : (
              <EmptyState
                icon={TrendingDown}
                title={t('noSavingsTitle')}
                description={t('noSavingsDesc')}
              />
            )}
          </CardContent>
        </Card>

        {/* Top 5 Purchased Products */}
        <Card>
          <CardHeader
            title={t('topPurchasedProducts')}
            subtitle={t('topPurchasedProductsDesc')}
          />
          <CardContent className="px-2 py-4">
            {hasTopProducts ? (
              <BarChart
                data={topProducts}
                xKey="name"
                bars={[{ key: 'count', color: 'var(--color-chart-2)', name: t('unitsPurchased') }]}
                height={260}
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

      {/* Supplier Performance & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-6 mb-6 sm:mb-8">
        {/* Top 5 Suppliers */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader
              title={t('topSupplierPerformance')}
              subtitle={t('fulfillmentPricing')}
            />
            <CardContent className="px-2 py-4">
              {hasTopSuppliers ? (
                <BarChart
                  data={topSuppliers}
                  xKey="name"
                  bars={[{ key: 'score', color: 'var(--color-chart-1)', name: t('performanceScore') }]}
                  height={260}
                  layout="horizontal"
                />
              ) : (
                <EmptyState
                  icon={Building2}
                  title={t('noTopSuppliersTitle')}
                  description={t('noTopSuppliersDesc')}
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Activity Card */}
        <Card>
          <CardHeader
            title={t('recentActivityTitle')}
            subtitle={t('recentActivitySubtitle')}
          />
          <CardContent className="pt-4">
            {activities.length > 0 ? (
              activities.map((activity, index) => (
                <ActivityItem
                  key={activity.id}
                  icon={FileText}
                  title={activity.title}
                  description={activity.description}
                  timestamp={new Date(activity.timestamp)}
                  isLast={index === activities.length - 1}
                />
              ))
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

      {/* Procurement Activity (full width) */}
      <Card>
        <CardHeader
          title={t('procurementActivity')}
          subtitle={t('spendingActivity')}
        />
        <CardContent className="px-2 py-4">
          {hasSpending ? (
            <BarChart
              data={spendingTrend}
              xKey="month"
              bars={[
                { key: 'spent', color: 'var(--color-chart-1)', name: t('spent') },
                { key: 'rfqs', color: 'var(--color-chart-2)', name: t('rfqs'), axis: 'right' },
              ]}
              height={280}
              showLegend
              yAxisFormatter={(value) => formatCompactCurrency(value, currency)}
              rightYAxisFormatter={(value) => formatNumber(value)}
              valueFormatters={{
                spent: (value) => formatCurrency(value, currency),
                rfqs: (value) => formatNumber(value),
              }}
            />
          ) : (
            <EmptyState
              icon={Wallet}
              title={t('noSpendingTitle')}
              description={t('noSpendingDesc')}
            />
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
