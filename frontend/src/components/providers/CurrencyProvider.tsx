'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getLocaleDefaultCurrency } from '@/constants/currencies';
import { useLocale } from 'next-intl';
import { useAuth } from '@/lib/auth';
import { useCurrentOrgProfile } from '@/hooks/useOrganizationProfile';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toast } from '@/lib/toast';

interface CurrencyContextType {
  preferredCurrency: string;
  setPreferredCurrency: (currency: string) => void;
  rates: Record<string, number>;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function getCurrencySnapshot(): string {
  return localStorage.getItem('preferredCurrency') ?? '';
}

function getServerSnapshot(): string {
  return '';
}

export function CurrencyProvider({
  children,
  rates,
}: {
  children: React.ReactNode;
  rates: Record<string, number>;
}) {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const orgId = user?.organization?.id;
  const { data: orgProfile } = useCurrentOrgProfile(!!orgId);

  const stored = useSyncExternalStore(subscribe, getCurrencySnapshot, getServerSnapshot);
  // Locally optimistic value applied immediately after a manual change, while
  // the org currency round-trips to the backend. Cleared on user change.
  const [optimistic, setOptimistic] = useState<string | null>(null);

  const orgCurrency = orgProfile?.currency ?? null;
  const fallback = getLocaleDefaultCurrency(locale);
  const preferredCurrency = (optimistic ?? orgCurrency ?? (stored || fallback)).toUpperCase();

  // Reset the optimistic override whenever the signed-in user changes so the
  // org currency (or an anonymous fallback) is re-read fresh.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOptimistic(null);
  }, [user?.id]);

  // Mirror the preferred currency + rates onto window globals during render so
  // the static formatters in lib/utils pick them up on FIRST paint (a useEffect
  // would only run after the commit, leaving every table cell stuck on USD).
  if (typeof window !== 'undefined') {
    // eslint-disable-next-line react-hooks/immutability -- render-time bridge to non-React globals
    window.__PREFERRED_CURRENCY__ = preferredCurrency;
    // eslint-disable-next-line react-hooks/immutability -- render-time bridge to non-React globals
    window.__EXCHANGE_RATES__ = rates;
  }

  const setPreferredCurrency = (currency: string) => {
    const code = currency.toUpperCase();
    // Local mirror (used as a display/fallback, e.g. on anonymous portal pages).
    localStorage.setItem('preferredCurrency', code);
    if (typeof window !== 'undefined') {
      window.__PREFERRED_CURRENCY__ = code;
    }
    setOptimistic(code);
    window.dispatchEvent(new Event('storage'));

    // Persist to the organization so every device/browser shares the same
    // currency instead of each having its own localStorage copy.
    if (orgId) {
      api
        .patch('/api/organizations/current', { currency: code })
        .then(() => {
          queryClient.invalidateQueries({
            queryKey: queryKeys.organizations.currentProfile(),
          });
        })
        .catch(() => {
          toast.error('Failed to save organization currency');
        });
    }
  };

  return (
    <CurrencyContext.Provider value={{ preferredCurrency, setPreferredCurrency, rates }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrencyContext() {
  const context = useContext(CurrencyContext);
  if (!context) {
    throw new Error('useCurrencyContext must be used within a CurrencyProvider');
  }
  return context;
}