export {};

declare global {
  interface Window {
    __PREFERRED_CURRENCY__?: string;
    __EXCHANGE_RATES__?: Record<string, number>;
  }
}