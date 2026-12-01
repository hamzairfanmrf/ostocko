type CurrencyObj = { code: string; name: string };

const currenciesData: CurrencyObj[] = JSON.parse(
  process.env.NEXT_PUBLIC_CURRENCIES || '[]'
);

export const CURRENCY_OPTIONS = currenciesData.map((c) => ({
  value: c.code,
  label: `${c.code} - ${c.name}`,
}));

export const CURRENCY_VALUES = currenciesData.map((c) => c.code);

/**
 * Currencies supported for plan pricing (add/edit plan).
 * Must match backend BILLING_CURRENCIES / Paddle-supported currencies.
 * Paddle does NOT support DZD or AED — they were removed to prevent
 * `unit_price.currency_code must be one of ...` sync failures.
 */
export const PLAN_CURRENCY_CODES = [
  'ARS',
  'AUD',
  'BRL',
  'CAD',
  'CHF',
  'CLP',
  'CNY',
  'COP',
  'CZK',
  'DKK',
  'EUR',
  'GBP',
  'HKD',
  'HUF',
  'ILS',
  'INR',
  'JPY',
  'KRW',
  'MXN',
  'NOK',
  'NZD',
  'PEN',
  'PLN',
  'RUB',
  'SEK',
  'SGD',
  'THB',
  'TRY',
  'TWD',
  'UAH',
  'USD',
  'VND',
  'ZAR',
] as const;

export type CurrencyCode = string;

export function getLocaleDefaultCurrency(locale: string): string {
  if (locale.startsWith('fr')) return 'EUR';
  return 'USD';
}
