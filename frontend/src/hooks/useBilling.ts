import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useGetApiErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type {
  AdminPendingIntent,
  AdminRenewInput,
  AdminResetUsageInput,
  AdminResetUsageResult,
  AdminSubscriptionActionResult,
  BillingPlansQueryParams,
  BillingProvider,
  CancelSubscriptionInput,
  ChangePlanInput,
  CreateCheckoutResponse,
  Feature,
  FeatureLimitType,
  GrantSubscriptionInput,
  GrantSubscriptionResult,
  OrgBillingStatusResponse,
  OrganizationSubscriptionResponse,
  OrgPricingPlanResponse,
  Plan,
  PlanFeature,
  PlanPrice,
  PlanTrial,
  PreviewChangeInput,
  ProviderEvent,
  ResumeSubscriptionInput,
  SubscriptionChangePreviewResponse,
  SubscriptionHistoryResponse,
  SubscriptionLifecycleResult,
  SubscriptionScheduledChangeResponse,
} from '@/types/billing';
import type {
  CreateCheckoutInput,
  CreatePlanInput,
  PlanFeaturesInput,
  PlanPriceInput,
  TrialInput,
  UpdateFeatureInput,
  UpdatePlanInput,
  UpdateProviderInput,
  UpdateTrialInput,
} from '@/schemas';

export const MINOR_UNIT_AMOUNT_PLACES = 100;

export function amountToMinorUnits(major: string | number): number {
  const value = typeof major === 'string' ? parseFloat(major) : major;
  return Math.round((Number.isNaN(value) ? 0 : value) * MINOR_UNIT_AMOUNT_PLACES);
}

export function minorUnitsToMajor(amount: number): string {
  return (amount / MINOR_UNIT_AMOUNT_PLACES).toFixed(2);
}

// ── Providers ──────────────────────────────────────────────────────────────

export function useBillingProviders() {
  return useQuery({
    queryKey: queryKeys.admin.billing.providers(),
    queryFn: async () => {
      const response = await api.get<BillingProvider[]>(
        '/api/admin/billing/providers',
      );
      return response.data ?? [];
    },
  });
}

export function useBillingProvider(id: string) {
  return useQuery({
    queryKey: queryKeys.admin.billing.provider(id),
    queryFn: async () => {
      const response = await api.get<BillingProvider>(
        `/api/admin/billing/providers/${id}`,
      );
      return response.data;
    },
    enabled: !!id,
  });
}

export function useProviderEvents(providerId: string) {
  return useQuery({
    queryKey: queryKeys.admin.billing.providerEvents(providerId),
    queryFn: async () => {
      const response = await api.get<ProviderEvent[]>(
        `/api/admin/billing/providers/${providerId}/events`,
      );
      return response.data ?? [];
    },
    enabled: !!providerId,
  });
}

export function useUpdateBillingProvider() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateProviderInput;
    }) => {
      const response = await api.patch<BillingProvider>(
        `/api/admin/billing/providers/${id}`,
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.providers(),
      });
      toast.success('Billing provider updated successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useToggleDefaultProvider() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const response = await api.patch<BillingProvider>(
        `/api/admin/billing/providers/${id}`,
        { isDefault: true },
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.providers(),
      });
      toast.success('Default billing provider updated');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Global app mode (sandbox / live) ─────────────────────────────────────────

export type BillingAppMode = 'sandbox' | 'production';

export interface BillingAppModeStatus {
  mode: BillingAppMode;
  provider: BillingProvider | null;
}

export function useBillingAppMode() {
  return useQuery({
    queryKey: queryKeys.admin.billing.appMode(),
    queryFn: async () => {
      const response = await api.get<BillingAppModeStatus>(
        '/api/admin/billing/providers/app-mode',
      );
      return response.data ?? null;
    },
  });
}

// ── Plans ──────────────────────────────────────────────────────────────────

export function useBillingPlans(params: BillingPlansQueryParams = {}) {
  return useQuery({
    queryKey: queryKeys.admin.billing.list(
      params as unknown as Record<string, unknown>,
    ),
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);

      const response = await api.get<Plan[]>(
        `/api/admin/billing/plans?${searchParams.toString()}`,
      );
      return {
        data: response.data ?? [],
        meta: response.meta,
      };
    },
  });
}

export function useBillingPlan(id: string) {
  return useQuery({
    queryKey: queryKeys.admin.billing.plan(id),
    queryFn: async () => {
      const response = await api.get<Plan>(`/api/admin/billing/plans/${id}`);
      return response.data;
    },
    enabled: !!id,
  });
}

export function useCreatePlan() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async (data: CreatePlanInput) => {
      const response = await api.post<Plan>('/api/admin/billing/plans', {
        ...planPayload(data),
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
      toast.success('Plan created successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useUpdatePlan() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdatePlanInput;
    }) => {
      const response = await api.patch<Plan>(`/api/admin/billing/plans/${id}`, {
        ...planPayload(data),
      });
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.plan(variables.id),
      });
      toast.success('Plan updated successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function planPayload(
  data: CreatePlanInput | UpdatePlanInput,
): Record<string, unknown> {
  const allowTrial = !!data.allowTrial;
  return {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.description !== undefined
      ? { description: data.description.trim() ? data.description.trim() : null }
      : {}),
    ...(data.organizationType !== undefined
      ? { organizationType: data.organizationType }
      : {}),
    ...(data.status !== undefined ? { status: data.status } : {}),
    ...(data.displayOrder !== undefined
      ? { displayOrder: Number(data.displayOrder) }
      : {}),
    allowTrial,
    trialDuration: allowTrial
      ? Number(data.trialDuration ?? 0) || null
      : null,
    trialDurationUnit: allowTrial ? data.trialDurationUnit || 'day' : null,
    ...('features' in data && data.features !== undefined ? { features: data.features } : {}),
  };
}

// Draft plan price rows from the plan form sheet (amount in major units).
export interface PlanBillingDraftPrice {
  id?: string;
  providerId: string;
  currency: string;
  amount: string;
  billingInterval: BillingInterval;
}

type BillingInterval = 'month' | 'year';

export function pricePayload(price: PlanBillingDraftPrice) {
  return {
    providerId: price.providerId,
    currency: price.currency.trim().toUpperCase(),
    amount: amountToMinorUnits(price.amount),
    billingInterval: price.billingInterval,
    billingIntervalCount: 1,
    status: 'ACTIVE',
  };
}

export function useCreatePlanWithPrices() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({
      plan,
      prices,
    }: {
      plan: CreatePlanInput;
      prices: PlanBillingDraftPrice[];
    }) => {
      const providerIds = [
        ...new Set(prices.map((price) => price.providerId)),
      ];
      const response = await api.post<Plan>('/api/admin/billing/plans', {
        ...planPayload(plan),
        providerIds,
      });
      const planId = response.data.id;
      for (const price of prices) {
        await api.post(`/api/admin/billing/plans/${planId}/prices`, {
          ...pricePayload(price),
        });
      }
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
      toast.success('Plan created successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useUpdatePlanWithPrices() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({
      id,
      plan,
      prices,
      removePriceIds,
    }: {
      id: string;
      plan: UpdatePlanInput;
      prices: PlanBillingDraftPrice[];
      removePriceIds: string[];
    }) => {
      await api.patch(`/api/admin/billing/plans/${id}`, {
        ...planPayload(plan),
      });
      for (const priceId of removePriceIds) {
        await api.delete(`/api/admin/billing/plans/${id}/prices/${priceId}`);
      }
      for (const price of prices) {
        if (price.id) {
          await api.patch(
            `/api/admin/billing/plans/${id}/prices/${price.id}`,
            { ...pricePayload(price) },
          );
        } else {
          await api.post(`/api/admin/billing/plans/${id}/prices`, {
            ...pricePayload(price),
          });
        }
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.plan(variables.id),
      });
      toast.success('Plan updated successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useChangePlanStatus() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
    }) => {
      const response = await api.patch<Plan>(`/api/admin/billing/plans/${id}`, {
        status,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
      toast.success('Plan status updated');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Prices (scoped to a plan) ──────────────────────────────────────────────

export function usePlanPrices(planId: string) {
  return useQuery({
    queryKey: queryKeys.admin.billing.prices(planId),
    queryFn: async () => {
      const response = await api.get<PlanPrice[]>(
        `/api/admin/billing/plans/${planId}/prices`,
      );
      return response.data ?? [];
    },
    enabled: !!planId,
  });
}

export function useCreatePlanPrice(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async (data: PlanPriceInput) => {
      const response = await api.post<PlanPrice>(
        `/api/admin/billing/plans/${planId}/prices`,
        {
          providerId: data.providerId,
          currency: data.currency.trim().toUpperCase(),
          amount: amountToMinorUnits(data.amount),
          billingInterval: data.billingInterval,
          billingIntervalCount: 1,
          status: data.status,
        },
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.prices(planId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.plan(planId) });
      toast.success('Plan price created successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useUpdatePlanPrice(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({
      priceId,
      data,
    }: {
      priceId: string;
      data: PlanPriceInput;
    }) => {
      const response = await api.patch<PlanPrice>(
        `/api/admin/billing/plans/${planId}/prices/${priceId}`,
        {
          providerId: data.providerId,
          currency: data.currency.trim().toUpperCase(),
          amount: amountToMinorUnits(data.amount),
          billingInterval: data.billingInterval,
          billingIntervalCount: 1,
          status: data.status,
        },
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.prices(planId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.plan(planId) });
      toast.success('Plan price updated successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useArchivePlanPrice(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({ priceId }: { priceId: string }) => {
      const response = await api.delete<PlanPrice>(
        `/api/admin/billing/plans/${planId}/prices/${priceId}`,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.prices(planId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.plan(planId) });
      toast.success('Plan price archived');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Provider sync (Phase 2) ───────────────────────────────────────────────────

export function useSyncPlan(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({ providerId }: { providerId: string }) => {
      const response = await api.post<Plan>(`/api/admin/billing/plans/${planId}/sync`, {
        providerId,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.plan(planId),
      });
      toast.success('Plan synced to provider successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useSyncPlanPrice(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({ priceId }: { priceId: string }) => {
      const response = await api.post<PlanPrice>(
        `/api/admin/billing/plans/${planId}/prices/${priceId}/sync`,
        {},
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.prices(planId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.plan(planId),
      });
      toast.success('Plan price synced to provider successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Feature registry (update metadata) ─────────────────────────────────────────

export function useBillingFeatures() {
  return useQuery({
    queryKey: queryKeys.admin.billing.features(),
    queryFn: async () => {
      const response = await api.get<Feature[]>('/api/admin/billing/features');
      return response.data ?? [];
    },
  });
}

export function useUpdateFeature() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateFeatureInput }) => {
      const response = await api.patch<Feature>(
        `/api/admin/billing/features/${id}`,
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.features(),
      });
      toast.success('Feature updated successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Plan features (bulk replace) ───────────────────────────────────────────────

export function usePlanFeatures(planId: string) {
  return useQuery({
    queryKey: queryKeys.admin.billing.planFeatures(planId),
    queryFn: async () => {
      const response = await api.get<PlanFeature[]>(
        `/api/admin/billing/plans/${planId}/features`,
      );
      return response.data ?? [];
    },
    enabled: !!planId,
  });
}

export function useReplacePlanFeatures(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async (data: PlanFeaturesInput) => {
      const response = await api.put<PlanFeature[]>(
        `/api/admin/billing/plans/${planId}/features`,
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.planFeatures(planId),
      });
      toast.success('Plan features saved successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Trials (scoped to a plan) ──────────────────────────────────────────────

export function usePlanTrials(planId: string) {
  return useQuery({
    queryKey: queryKeys.admin.billing.trials(planId),
    queryFn: async () => {
      const response = await api.get<PlanTrial[]>(
        `/api/admin/billing/plans/${planId}/trials`,
      );
      return response.data ?? [];
    },
    enabled: !!planId,
  });
}

export function useCreatePlanTrial(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async (data: TrialInput) => {
      const response = await api.post<PlanTrial>(
        `/api/admin/billing/plans/${planId}/trials`,
        {
          name: data.name,
          duration: Number(data.duration),
          durationUnit: data.durationUnit,
          priority: Number(data.priority),
          status: data.status,
        },
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.trials(planId),
      });
      toast.success('Trial definition created successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useUpdatePlanTrial(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({
      trialId,
      data,
    }: {
      trialId: string;
      data: UpdateTrialInput;
    }) => {
      const response = await api.patch<PlanTrial>(
        `/api/admin/billing/plans/${planId}/trials/${trialId}`,
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.trials(planId),
      });
      toast.success('Trial definition updated successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useDeactivatePlanTrial(planId: string) {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async ({ trialId }: { trialId: string }) => {
      const response = await api.delete<PlanTrial>(
        `/api/admin/billing/plans/${planId}/trials/${trialId}`,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.billing.trials(planId),
      });
      toast.success('Trial definition deactivated');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Public pricing (marketing — no auth) ───────────────────────────────────
// Fetch with organizationType to show PHARMACY vs SUPPLIER pricing separately
export function usePublicPricingPlans(organizationType?: 'PHARMACY' | 'SUPPLIER' | string) {
  const normalized = organizationType?.toUpperCase().trim();
  return useQuery({
    queryKey: queryKeys.public.billing.plans(normalized),
    queryFn: async () => {
      const qs = normalized ? `?organizationType=${encodeURIComponent(normalized)}` : '';
      const response = await api.get<OrgPricingPlanResponse[]>(
        `/api/public/billing/plans${qs}`,
      );
      return response.data ?? [];
    },
  });
}

export function usePublicFeatures() {
  return useQuery({
    queryKey: queryKeys.public.billing.features(),
    queryFn: async () => {
      const response = await api.get<Feature[]>('/api/public/billing/features');
      return response.data ?? [];
    },
  });
}

// ── Org-facing billing (Phase 3.1) ──────────────────────────────────────────

export function useOrgPricingPlans() {
  return useQuery({
    queryKey: queryKeys.organizations.billing.plans(),
    queryFn: async () => {
      const response = await api.get<OrgPricingPlanResponse[]>(
        '/api/organizations/billing/plans',
      );
      return response.data ?? [];
    },
  });
}

export function useOrgSubscription() {
  return useQuery({
    queryKey: queryKeys.organizations.billing.subscription(),
    queryFn: async () => {
      const response = await api.get<OrganizationSubscriptionResponse | null>(
        '/api/organizations/billing/subscription',
      );
      return response.data ?? null;
    },
  });
}

export function useOrgLatestSubscription() {
  return useQuery({
    queryKey: queryKeys.organizations.billing.latestSubscription(),
    queryFn: async () => {
      const response = await api.get<OrganizationSubscriptionResponse | null>(
        '/api/organizations/billing/subscription/latest',
      );
      return response.data ?? null;
    },
  });
}

export function useOrgBillingStatus() {
  return useQuery({
    queryKey: queryKeys.organizations.billing.status(),
    queryFn: async () => {
      const response = await api.get<OrgBillingStatusResponse>(
        '/api/organizations/billing/status',
      );
      return response.data ?? null;
    },
    retry: 1,
    staleTime: 30_000,
    // Poll so a stuck "activating" state self-resolves when the pending
    // checkout claim expires, and so a webhook-confirmed subscription lands
    // without a manual refresh.
    refetchInterval: 60_000,
  });
}

// ── Admin subscriptions list ──────────────────────────────────────────────

export interface AdminSubscriptionsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  organizationType?: string;
  sortBy?: string;
  order?: 'asc' | 'desc';
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface AdminSubscription {
  id: string;
  status: string;
  billingSource: string;
  providerStatus: string | null;
  providerSubscriptionId: string | null;
  planId: string;
  planPriceId: string;
  currency: string;
  amount: number;
  billingInterval: BillingInterval;
  billingIntervalCount: number;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  startedAt: string | null;
  firstBilledAt: string | null;
  nextBilledAt: string | null;
  canceledAt: string | null;
  trialStart: string | null;
  trialEnd: string | null;
  createdAt: string;
  updatedAt: string;
  organization: {
    id: string;
    name: string;
    type: string;
    email: string;
  };
  plan: {
    id: string;
    name: string;
    label?: string | null;
  };
  planPrice: {
    id: string;
    currency: string;
    amount: number;
    billingInterval: BillingInterval;
    billingIntervalCount: number;
  };
  provider: {
    id: string;
    name: string;
    providerKey: string;
    environment: string;
  } | null;
}

export function useAdminSubscriptions(params: AdminSubscriptionsQueryParams = {}) {
  return useQuery({
    queryKey: queryKeys.admin.billing.subscriptions(
      params as unknown as Record<string, unknown>,
    ),
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);

      const response = await api.get<AdminSubscription[]>(
        `/api/admin/subscriptions?${searchParams.toString()}`,
      );
      return {
        data: response.data ?? [],
        meta: response.meta,
      };
    },
  });
}

export interface AdminSubscriptionDetail extends Omit<AdminSubscription, 'organization'> {
  organization: {
    id: string;
    name: string;
    type: string;
    email: string;
    website: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    country: string | null;
    status: string;
    createdAt: string;
  };
  plan: {
    id: string;
    name: string;
    label?: string | null;
    description: string | null;
    organizationType: string;
    displayOrder: number;
    features: Array<{
      planId: string;
      featureId: string;
      enabled: boolean;
      limitType: FeatureLimitType;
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
    }>;
  };
  history: SubscriptionHistoryResponse[];
  scheduledChanges: Array<{
    id: string;
    changeType: string;
    status: string;
    effectiveAt: string | null;
  }>;
}

export function useAdminSubscription(id: string) {
  return useQuery({
    queryKey: queryKeys.admin.billing.subscription(id),
    queryFn: async () => {
      const response = await api.get<AdminSubscriptionDetail>(
        `/api/admin/subscriptions/${id}`,
      );
      return response.data;
    },
    enabled: !!id,
  });
}

export function useCreateOrgCheckout() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async (data: CreateCheckoutInput) => {
      const response = await api.post<CreateCheckoutResponse>(
        '/api/organizations/billing/checkout',
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.billing.all(),
      });
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

/** Releases the org's in-flight checkout claim so a stuck "activating" state
 *  can be dismissed (abandoned checkout). Idempotent. */
export function useAbandonCheckout() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async () => {
      const response = await api.post<{ ok: boolean; expired: number }>(
        '/api/organizations/billing/checkout/abandon',
        {},
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.billing.all(),
      });
      toast.success(tSuccess('checkoutAbandoned'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Admin subscription management (Phase 3.3) ────────────────────────────────

function invalidateAdminSubscription(
  queryClient: ReturnType<typeof useQueryClient>,
  subscriptionId?: string,
) {
  queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
  queryClient.invalidateQueries({
    queryKey: queryKeys.admin.billing.pendingIntents(),
  });
  if (subscriptionId) {
    queryClient.invalidateQueries({
      queryKey: queryKeys.admin.billing.subscription(subscriptionId),
    });
  }
}

export function useAdminPendingIntents() {
  return useQuery({
    queryKey: queryKeys.admin.billing.pendingIntents(),
    queryFn: async () => {
      const response = await api.get<AdminPendingIntent[]>(
        '/api/admin/subscriptions/pending-intents',
      );
      return response.data ?? [];
    },
  });
}

export function useGrantSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async (data: GrantSubscriptionInput) => {
      const response = await api.post<GrantSubscriptionResult>(
        '/api/admin/subscriptions/grant',
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      invalidateAdminSubscription(queryClient);
      toast.success(tSuccess('subscriptionGranted'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminCancelSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: CancelSubscriptionInput;
    }) => {
      const response = await api.post<AdminSubscriptionActionResult>(
        `/api/admin/subscriptions/${id}/cancel`,
        data,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      invalidateAdminSubscription(queryClient, variables.id);
      toast.success(tSuccess('subscriptionCanceled'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminPauseSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const response = await api.post<AdminSubscriptionActionResult>(
        `/api/admin/subscriptions/${id}/pause`,
        {},
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      invalidateAdminSubscription(queryClient, variables.id);
      toast.success(tSuccess('subscriptionPaused'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminResumeSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const response = await api.post<AdminSubscriptionActionResult>(
        `/api/admin/subscriptions/${id}/resume`,
        {},
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      invalidateAdminSubscription(queryClient, variables.id);
      toast.success(tSuccess('subscriptionResumed'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminChangePlan() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: ChangePlanInput }) => {
      const response = await api.post<AdminSubscriptionActionResult>(
        `/api/admin/subscriptions/${id}/change-plan`,
        data,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      invalidateAdminSubscription(queryClient, variables.id);
      toast.success(tSuccess('subscriptionPlanChanged'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminRenewSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: AdminRenewInput }) => {
      const response = await api.post<AdminSubscriptionActionResult>(
        `/api/admin/subscriptions/${id}/renew`,
        data,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      invalidateAdminSubscription(queryClient, variables.id);
      toast.success(tSuccess('subscriptionRenewed'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminResetUsage() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: AdminResetUsageInput }) => {
      const response = await api.post<AdminResetUsageResult>(
        `/api/admin/subscriptions/${id}/reset-usage`,
        data,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      invalidateAdminSubscription(queryClient, variables.id);
      toast.success(tSuccess('subscriptionUsageReset'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminReconcileSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const response = await api.post<GrantSubscriptionResult>(
        `/api/admin/subscriptions/${id}/reconcile`,
        {},
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      invalidateAdminSubscription(queryClient, variables.id);
      toast.success(tSuccess('subscriptionReconciled'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useAdminReconcileIntent() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async ({ intentId }: { intentId: string }) => {
      const response = await api.post<GrantSubscriptionResult>(
        `/api/admin/subscriptions/intents/${intentId}/reconcile`,
        {},
      );
      return response.data;
    },
    onSuccess: () => {
      invalidateAdminSubscription(queryClient);
      toast.success(tSuccess('checkoutIntentReconciled'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// ── Org-facing subscription management (Phase 3.2) ──────────────────────────

export interface SubscriptionHistoryFilters {
  page?: number;
  limit?: number;
  search?: string;
}

interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function useOrgSubscriptionHistory(
  filters: SubscriptionHistoryFilters = {},
) {
  const { page = 1, limit = 20, search } = filters;
  return useQuery({
    queryKey: queryKeys.organizations.billing.history(
      filters as Record<string, unknown>,
    ),
    queryFn: async () => {
      const searchParams = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
      });
      if (search) searchParams.set('search', search);
      const response = await api.get<SubscriptionHistoryResponse[]>(
        `/api/organizations/billing/subscription/history?${searchParams}`,
      );
      return {
        data: response.data ?? [],
        meta: response.meta as PaginatedMeta | undefined,
      };
    },
  });
}

export function useOrgScheduledChanges() {
  return useQuery({
    queryKey: queryKeys.organizations.billing.scheduledChanges(),
    queryFn: async () => {
      const response = await api.get<SubscriptionScheduledChangeResponse[]>(
        '/api/organizations/billing/subscription/scheduled-changes',
      );
      return response.data ?? [];
    },
  });
}

export function usePreviewSubscriptionChange() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  return useMutation({
    mutationFn: async (data: PreviewChangeInput) => {
      const response = await api.post<SubscriptionChangePreviewResponse>(
        '/api/organizations/billing/subscription/preview-change',
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.billing.all(),
      });
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useChangeSubscriptionPlan() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async (data: ChangePlanInput) => {
      const response = await api.post<SubscriptionLifecycleResult>(
        '/api/organizations/billing/subscription/change-plan',
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.billing.all(),
      });
      toast.success(tSuccess('subscriptionPlanUpdated'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useCancelSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async (data: CancelSubscriptionInput) => {
      const response = await api.post<SubscriptionLifecycleResult>(
        '/api/organizations/billing/subscription/cancel',
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.billing.all(),
      });
      toast.success(tSuccess('subscriptionCancellationScheduled'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useResumeSubscription() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');
  return useMutation({
    mutationFn: async (data: ResumeSubscriptionInput) => {
      const response = await api.post<SubscriptionLifecycleResult>(
        '/api/organizations/billing/subscription/resume',
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.billing.all(),
      });
      toast.success(tSuccess('subscriptionResumed'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export type {
  BillingPlansQueryParams,
  BillingProvider,
  Feature,
  OrgBillingStatusResponse,
  OrgPricingPlanResponse,
  OrganizationSubscriptionResponse,
  Plan,
  PlanFeature,
  PlanPrice,
  PlanTrial,
  ProviderEvent,
  CreateCheckoutResponse,
};