import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type PaywallIntent = 'create' | 'list' | 'detail';
export type PaywallReason =
  | 'no_subscription'
  | 'subscription_expired'
  | 'feature_disabled'
  | 'limit_reached'
  | null;

export interface PaywallTeaser {
  id: string;
  count: number;
}

export interface EntitlementCheck {
  allowed: boolean;
  featureKey: string;
  usage: number | null;
  limit: number | null;
  limitReached: boolean;
  reason: PaywallReason;
}

export interface PaywallContext {
  feature: string;
  intent: PaywallIntent;
  blocked: boolean;
  reason: PaywallReason;
  subscription: {
    status: string | null;
    planName: string | null;
    planLabel: string | null;
    trialEnd: string | null;
    cancelAt: string | null;
  };
  check: EntitlementCheck;
  upsell: {
    template:
      | 'no_subscription'
      | 'subscription_expired'
      | 'feature_disabled'
      | 'limit_reached'
      | 'allowed';
    params: Record<string, number | string | null>;
    teasers: PaywallTeaser[];
  };
}

/**
 * Fetch rich paywall context with dynamic real numbers computed on backend.
 */
export function usePaywallContext(
  feature: string,
  intent: PaywallIntent,
  resourceId?: string,
  options?: { enabled?: boolean },
) {
  const isEnabled = options?.enabled !== false && !!feature && !!intent;

  return useQuery({
    queryKey: ['billing', 'entitlements', 'context', feature, intent, resourceId],
    queryFn: async () => {
      const params = new URLSearchParams({
        feature,
        intent,
      });
      if (resourceId) {
        params.set('resourceId', resourceId);
      }

      const response = await api.get<PaywallContext>(
        `/api/billing/entitlements/context?${params.toString()}`,
      );
      return response.data;
    },
    enabled: isEnabled,
    staleTime: 15_000,
  });
}

/**
 * Perform a lightweight feature entitlement check.
 */
export function useEntitlementCheck(feature: string, options?: { enabled?: boolean }) {
  const isEnabled = options?.enabled !== false && !!feature;

  return useQuery({
    queryKey: ['billing', 'entitlements', 'check', feature],
    queryFn: async () => {
      const response = await api.get<EntitlementCheck>(
        `/api/billing/entitlements/check?feature=${encodeURIComponent(feature)}`,
      );
      return response.data;
    },
    enabled: isEnabled,
    staleTime: 15_000,
  });
}
