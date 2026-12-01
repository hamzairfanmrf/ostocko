import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export interface PharmacyDashboardStats {
  currency: string;
  currencySymbol: string;
  kpis: {
    totalRfqs: number;
    totalRfqsChange?: string;
    totalSavings: number;
    totalSavingsChange?: string;
    savingsThisMonth: number;
    savingsThisMonthChange?: string;
    pendingPos: number;
    pendingPosChange?: string;
    quotations: number;
    quotationsChange?: string;
  };
  costSavingsTrend: Array<{ month: string; savings: number }>;
  spendingTrend: Array<{ month: string; rfqs: number; spent: number }>;
  topProducts: Array<{ name: string; count: number }>;
  topSuppliers: Array<{ name: string; orders: number; score: number }>;
  activities: Array<{
    id: string;
    title: string;
    description: string;
    timestamp: string;
    type: string;
  }>;
}

export interface SupplierDashboardStats {
  currency: string;
  currencySymbol: string;
  kpis: {
    totalQuotations: number;
    totalQuotationsChange?: string;
    winRate: number;
    winRateChange?: string;
    avgResponseTime: number;
    avgResponseTimeChange?: string;
    monthlyRevenue: number;
    monthlyRevenueChange?: string;
  };
  revenueTrend: Array<{ month: string; revenue: number }>;
  quotationActivity: Array<{ month: string; submitted: number; won: number }>;
  quotationStatus: Array<{ status: string; count: number }>;
  topPharmacies: Array<{ pharmacy: string; orders: number }>;
  topSoldProducts: Array<{ name: string; count: number }>;
  activities: Array<{
    id: string;
    title: string;
    description: string;
    timestamp: string;
    type: string;
  }>;
  quotationRequests: Array<{
    id: string;
    rfqId: string;
    pharmacy: string;
    items: number;
    status: 'pending' | 'submitted' | 'won' | 'lost';
    deadline: string | null;
    potentialRevenue: number | null;
  }>;
  performance: {
    fulfillmentRate: number;
    avgRating: number;
    performanceScore: number;
    pendingRfqs: number;
  };
  totalRevenue: number;
}

export function usePharmacyDashboardStats() {
  return useQuery({
    queryKey: queryKeys.dashboard.pharmacy(),
    queryFn: async () => {
      const response = await api.get<PharmacyDashboardStats>(
        '/api/dashboard/pharmacy',
      );
      return response.data;
    },
  });
}

export function useSupplierDashboardStats(enabled = true) {
  return useQuery({
    queryKey: queryKeys.dashboard.supplier(),
    queryFn: async () => {
      const response = await api.get<SupplierDashboardStats>(
        '/api/dashboard/supplier',
      );
      return response.data;
    },
    enabled,
  });
}

export interface PlatformAdminStats {
  currency: string;
  currencySymbol: string;
  kpis: {
    totalPharmacies: number;
    totalPharmaciesChange?: string;
    totalSuppliers: number;
    totalSuppliersChange?: string;
    totalUsers: number;
    monthlyRevenue: number;
    monthlyRevenueChange?: string;
    ordersThisMonth: number;
    ordersThisMonthChange?: string;
  };
  revenueTrend: Array<{ month: string; revenue: number }>;
  tenantGrowth: Array<{ month: string; pharmacies: number; suppliers: number }>;
  orderVolumeTrend: Array<{ month: string; orders: number }>;
  topOrganizations: Array<{
    id: string;
    name: string;
    type: string;
    activeUsers: number;
    monthlyOrders: number;
    revenue: number;
    status: string;
  }>;
  topProducts: Array<{ name: string; count: number }>;
  pharmaciesByCountryTrend: Array<{ country: string; count: number }>;
  suppliersByCountryTrend: Array<{ country: string; count: number }>;
  recentActivity: Array<{
    id: string;
    title: string;
    description: string;
    timestamp: string;
    type: string;
  }>;
}

export function useAdminDashboardStats() {
  return useQuery({
    queryKey: queryKeys.admin.dashboard.stats(),
    queryFn: async () => {
      const response = await api.get<PlatformAdminStats>('/api/admin/dashboard');
      return response.data;
    },
  });
}