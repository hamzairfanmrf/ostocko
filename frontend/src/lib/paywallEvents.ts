export const PAYWALL_REQUIRED_EVENT = 'billing:paywall-required';

export interface PaywallEventPayload {
  feature: string;
  reason?: string | null;
}

/**
 * Dispatch a global paywall event. The app-level <PaywallProvider> listens for
 * this and renders the upgrade modal, so any gated API rejection is surfaced
 * as a rich upsell prompt instead of a bare error toast.
 */
export function dispatchPaywallRequired(payload: PaywallEventPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<PaywallEventPayload>(PAYWALL_REQUIRED_EVENT, {
      detail: payload,
    }),
  );
}

// ── Toast suppression ───────────────────────────────────────────────────────
// When a gated endpoint rejects with FEATURE_NOT_ALLOWED, the calling mutation
// still fires toast.error(error.message). We short-circuit that toast so the
// paywall modal is the single, unambiguous notification.

let suppressErrorToastUntil = 0;

export function markPaywallShown(): void {
  suppressErrorToastUntil = Date.now() + 800;
}

export function shouldSuppressErrorToast(): boolean {
  return Date.now() < suppressErrorToastUntil;
}