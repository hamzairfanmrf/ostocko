import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';

// ── Price checks ────────────────────────────────────────────────────────────

export type PriceCheckLineStatus = 'CHEAPER' | 'BEST_PRICE' | 'NO_CURRENT_PRICE' | 'NO_MATCH';

export interface PriceCheckOffer {
  productId: string;
  productName: string;
  supplierId: string;
  supplierName: string;
  supplierMinOrderAmount: number | null;
  unitPrice: number;
  effectiveUnitPrice: number;
  isClearance: boolean;
  expiryDate: string | null;
  confidence: 'HIGH' | 'MEDIUM';
  score: number;
}

export interface PriceCheckLine {
  rowNumber: number;
  name: string;
  quantity: number;
  currentPrice: number | null;
  status: PriceCheckLineStatus;
  offers: PriceCheckOffer[];
  bestUnitPrice: number | null;
  savings: number;
  savingsPercent: number | null;
}

export interface SupplierPlanEntry {
  supplierId: string;
  supplierName: string;
  lineCount: number;
  subtotal: number;
  minOrderAmount: number | null;
  shortfall: number;
  topUps: SupplierTopUp[];
  topUpsReachMinimum: boolean;
}

export interface SupplierTopUp {
  rowNumber: number;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  extraCost: number;
}

export interface PriceCheckSummary {
  id: string;
  name: string;
  fileName: string | null;
  currency: string;
  lineCount: number;
  matchedCount: number;
  currentTotal: number;
  bestTotal: number;
  potentialSavings: number;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  errorMessage: string | null;
  rfqId: string | null;
  createdAt: string;
}

export interface PriceCheckDetail extends PriceCheckSummary {
  lines: PriceCheckLine[];
  supplierPlan: SupplierPlanEntry[];
}

const keys = {
  priceChecks: ['priceChecks'] as const,
  priceCheckList: (page: number) => ['priceChecks', 'list', page] as const,
  priceCheck: (id: string) => ['priceChecks', 'detail', id] as const,
  deals: (params: Record<string, unknown>) => ['deals', params] as const,
  savings: (from?: string, to?: string) => ['savingsReport', from ?? null, to ?? null] as const,
};

export function usePriceChecks(page = 1) {
  return useQuery({
    queryKey: keys.priceCheckList(page),
    queryFn: async () => {
      const res = await api.get<PriceCheckSummary[]>(`/api/price-checks?page=${page}&limit=20`);
      return { data: res.data ?? [], meta: res.meta as { total?: number; totalPages?: number } | undefined };
    },
    placeholderData: keepPreviousData,
  });
}

export interface PriceCheckCapabilities {
  spreadsheets: boolean;
  textPdf: boolean;
  scansAndPhotos: boolean;
  aiExtraction: boolean;
}

export function usePriceCheckCapabilities() {
  return useQuery({
    queryKey: ['priceChecks', 'capabilities'] as const,
    queryFn: async () => (await api.get<PriceCheckCapabilities>('/api/price-checks/capabilities')).data,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePriceCheck(id: string | undefined) {
  return useQuery({
    queryKey: keys.priceCheck(id ?? ''),
    queryFn: async () => (await api.get<PriceCheckDetail>(`/api/price-checks/${id}`)).data,
    enabled: !!id,
    // A scanned document is read in the background: poll until it is done.
    refetchInterval: (query) => (query.state.data?.status === 'PROCESSING' ? 4000 : false),
  });
}

export function useCreatePriceCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { file?: File; text?: string; name?: string }) => {
      if (input.file) {
        const form = new FormData();
        form.append('file', input.file);
        if (input.name) form.append('name', input.name);
        return (await api.upload<PriceCheckDetail>('/api/price-checks', form)).data;
      }
      return (await api.post<PriceCheckDetail>('/api/price-checks', { text: input.text, name: input.name || undefined })).data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.priceChecks }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateRfqFromPriceCheck(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (includeUnmatched: boolean) =>
      (await api.post<{ rfqId: string; itemCount: number; supplierCount: number }>(`/api/price-checks/${id}/rfq`, { includeUnmatched })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.priceChecks }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeletePriceCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/api/price-checks/${id}`); },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.priceChecks }),
    onError: (e: Error) => toast.error(e.message),
  });
}

// ── Clearance deals ─────────────────────────────────────────────────────────

export interface Deal {
  id: string;
  productName: string;
  manufacturer: string | null;
  imageUrl: string | null;
  supplierId: string;
  supplierName: string;
  supplierMinOrderAmount: number | null;
  currency: string | null;
  unitPrice: number;
  clearancePrice: number;
  discountPercent: number;
  expiryDate: string;
  daysToExpiry: number;
  quantity: number | null;
}

export function useDeals(params: { page: number; search?: string; sort: 'expiry' | 'price' | 'newest' }) {
  return useQuery({
    queryKey: keys.deals(params),
    queryFn: async () => {
      const sp = new URLSearchParams({ page: String(params.page), limit: '24', sort: params.sort });
      if (params.search) sp.set('search', params.search);
      const res = await api.get<Deal[]>(`/api/deals?${sp.toString()}`);
      return { data: res.data ?? [], meta: res.meta as { total?: number; totalPages?: number } | undefined };
    },
    placeholderData: keepPreviousData,
  });
}

// ── Savings report ──────────────────────────────────────────────────────────

interface SavingsBucket {
  spend: number;
  savedVsAverage: number;
  savedVsHighest: number;
}

export interface SavingsReport {
  currency: string;
  from: string;
  to: string;
  totals: SavingsBucket & {
    awardedLines: number;
    comparableLines: number;
    comparableSpend: number;
    savedPercent: number | null;
  };
  byMonth: Array<SavingsBucket & { month: string }>;
  bySupplier: Array<SavingsBucket & { supplierName: string; lines: number }>;
  priceChecks: { count: number; checkedSpend: number; potentialSavings: number };
}

export function useSavingsReport(from?: string, to?: string) {
  return useQuery({
    queryKey: keys.savings(from, to),
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (from) sp.set('from', from);
      if (to) sp.set('to', to);
      return (await api.get<SavingsReport>(`/api/savings/report?${sp.toString()}`)).data;
    },
    placeholderData: keepPreviousData,
  });
}
