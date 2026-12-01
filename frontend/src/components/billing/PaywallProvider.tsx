'use client';

import { useEffect, useState } from 'react';
import { PaywallModal } from '@/components/billing/PaywallModal';
import {
  PAYWALL_REQUIRED_EVENT,
  type PaywallEventPayload,
} from '@/lib/paywallEvents';

/**
 * App-level listener that turns any FEATURE_NOT_ALLOWED API rejection into a
 * proper paywall modal. Mounted once in Providers, it catches gated actions
 * from anywhere in the app — even flows that aren't yet guarded upfront — so a
 * blocked org always sees the populated upgrade prompt, never a bare toast.
 */
export function PaywallProvider() {
  const [paywall, setPaywall] = useState<{
    feature: string;
    reason?: string | null;
  } | null>(null);

  useEffect(() => {
    const handlePaywall = (event: Event) => {
      const detail = (event as CustomEvent<PaywallEventPayload>).detail;
      setPaywall({ feature: detail.feature, reason: detail.reason });
    };
    window.addEventListener(PAYWALL_REQUIRED_EVENT, handlePaywall);
    return () => window.removeEventListener(PAYWALL_REQUIRED_EVENT, handlePaywall);
  }, []);

  return (
    <PaywallModal
      isOpen={paywall !== null}
      onClose={() => setPaywall(null)}
      feature={paywall?.feature ?? 'rfq'}
      intent="create"
    />
  );
}