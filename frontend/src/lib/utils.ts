import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const KNOWN_CURRENCIES = new Set([
  'AED','AFN','ALL','AMD','ANG','AOA','ARS','AUD','AWG','AZN',
  'BAM','BBD','BDT','BGN','BHD','BIF','BMD','BND','BOB','BRL','BSD','BTN','BWP','BYN','BZD',
  'CAD','CDF','CHF','CLP','CNY','COP','CRC','CUP','CVE','CZK',
  'DJF','DKK','DOP','DZD',
  'EGP','ERN','ETB','EUR',
  'FJD','FKP','FOK','GBP','GEL','GGP','GHS','GIP','GMD','GNF','GTQ','GYD',
  'HKD','HNL','HRK','HTG','HUF',
  'IDR','ILS','IMP','INR','IQD','IRR','ISK',
  'JEP','JMD','JOD','JPY',
  'KES','KGS','KHR','KID','KMF','KRW','KWD','KYD','KZT',
  'LAK','LBP','LKR','LRD','LSL','LYD',
  'MAD','MDL','MGA','MKD','MMK','MNT','MOP','MRU','MUR','MVR','MWK','MXN','MYR','MZN',
  'NAD','NGN','NIO','NOK','NPR','NZD',
  'OMR',
  'PAB','PEN','PGK','PHP','PKR','PLN','PYG',
  'QAR',
  'RON','RSD','RUB','RWF',
  'SAR','SBD','SCR','SDG','SEK','SGD','SHP','SLE','SLL','SOS','SRD','SSP','STN','SYP','SZL',
  'THB','TJS','TMT','TND','TOP','TRY','TTD','TVD','TWD','TZS',
  'UAH','UGX','USD','UYU','UZS',
  'VES','VND','VUV',
  'WST',
  'XAF','XCD','XDR','XOF','XPF',
  'YER',
  'ZAR','ZMW','ZWL',
]);

const CURRENCY_ALIASES: Record<string, string> = {
  DA: 'DZD',
  DT: 'TND',
  DH: 'MAD',
  LE: 'EGP',
  LL: 'LBP',
  LS: 'SYP',
  SP: 'SYP',
  SD: 'SDG',
  RD: 'RWF',
  FG: 'GNF',
};

const FALLBACK_CURRENCY = 'USD';

function resolveCurrency(code: string): string {
  const upper = code.toUpperCase();
  return CURRENCY_ALIASES[upper] ?? upper;
}

export function formatCurrency(value: number, currency?: string | null): string {
  let fromCode = resolveCurrency(currency ?? FALLBACK_CURRENCY);
  let toCode = fromCode;
  let finalValue = value;

  // Use global currency variables injected by CurrencyProvider for client-side conversions
  if (typeof window !== 'undefined') {
    const preferred = window.__PREFERRED_CURRENCY__;
    const rates = window.__EXCHANGE_RATES__;
    
    if (preferred && rates && fromCode !== preferred) {
      if (rates[fromCode] && rates[preferred]) {
        toCode = preferred;
        const rateFromToBase = 1 / rates[fromCode];
        const rateBaseToTarget = rates[preferred];
        finalValue = value * (rateFromToBase * rateBaseToTarget);
      }
    }
  }

  const valid = KNOWN_CURRENCIES.has(toCode);
  const locale =
    typeof document !== 'undefined' && document.documentElement?.lang
      ? document.documentElement.lang
      : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: valid ? toCode : FALLBACK_CURRENCY,
    }).format(finalValue);
  } catch {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: FALLBACK_CURRENCY,
    }).format(finalValue);
  }
}

export function formatNumber(value: number, options?: { padZero?: boolean; minFractionDigits?: number; maxFractionDigits?: number }): string {
  const shouldPad = options?.padZero !== false;
  const minIntegerDigits = shouldPad && value >= 0 && value < 10 ? 2 : 1;
  try {
    return new Intl.NumberFormat('en-US', {
      minimumIntegerDigits: minIntegerDigits,
      minimumFractionDigits: options?.minFractionDigits ?? 0,
      maximumFractionDigits: options?.maxFractionDigits ?? 2,
    }).format(value);
  } catch {
    return new Intl.NumberFormat('en-US', {
      minimumIntegerDigits: minIntegerDigits,
    }).format(value);
  }
}
