'use client';

import { useLocale } from 'next-intl';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';

const FALLBACK_CURRENCY = 'USD';

interface FormatNumberOptions {
  padZero?: boolean;
  minFractionDigits?: number;
  maxFractionDigits?: number;
}

export function useFormatters() {
  const locale = useLocale();
  const { preferredCurrency, rates } = useCurrencyContext();

  /**
   * Converts a value from its original currency to the user's preferred currency,
   * then formats it based on their locale.
   */
  const formatCurrency = (value: number, originalCurrency?: string | null): string => {
    const from = (originalCurrency || FALLBACK_CURRENCY).toUpperCase();
    const to = preferredCurrency.toUpperCase();

    let convertedValue = value;

    // Convert only if both currencies are in the rates dictionary and they are different
    if (from !== to && rates[from] && rates[to]) {
      // Rates are typically relative to a base (like USD)
      const rateFromToBase = 1 / rates[from];
      const rateBaseToTarget = rates[to];
      const conversionRate = rateFromToBase * rateBaseToTarget;
      
      convertedValue = value * conversionRate;
    }

    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: to,
      }).format(convertedValue);
    } catch {
      // Fallback if the currency code is invalid or locale is weird
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: FALLBACK_CURRENCY,
      }).format(convertedValue);
    }
  };

  /**
   * Formats a compact currency value (e.g. €45K) converted to the user's
   * preferred currency, for chart axes and dense displays.
   */
  const formatCompactCurrency = (
    value: number,
    originalCurrency?: string | null,
  ): string => {
    const from = (originalCurrency || FALLBACK_CURRENCY).toUpperCase();
    const to = preferredCurrency.toUpperCase();

    let convertedValue = value;

    if (from !== to && rates[from] && rates[to]) {
      const rateFromToBase = 1 / rates[from];
      const rateBaseToTarget = rates[to];
      convertedValue = value * rateFromToBase * rateBaseToTarget;
    }

    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: to,
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(convertedValue);
    } catch {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: FALLBACK_CURRENCY,
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(convertedValue);
    }
  };

  /**
   * Splits a converted currency value into its integer part, decimal part and
   * currency code so components can style them independently (e.g. small
   * decimals next to a large integer with the code on the right).
   */
  const formatCurrencyParts = (
    value: number,
    originalCurrency?: string | null,
  ): { integer: string; fraction: string; decimalSeparator: string; currency: string } => {
    const from = (originalCurrency || FALLBACK_CURRENCY).toUpperCase();
    const to = preferredCurrency.toUpperCase();

    let convertedValue = value;

    if (from !== to && rates[from] && rates[to]) {
      const rateFromToBase = 1 / rates[from];
      const rateBaseToTarget = rates[to];
      convertedValue = value * rateFromToBase * rateBaseToTarget;
    }

    let parts: Intl.NumberFormatPart[];
    let currency = to;
    try {
      parts = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: to,
      }).formatToParts(convertedValue);
    } catch {
      parts = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: FALLBACK_CURRENCY,
      }).formatToParts(convertedValue);
      currency = FALLBACK_CURRENCY;
    }

    const get = (type: string) =>
      parts
        .filter((part) => part.type === type)
        .map((part) => part.value)
        .join('');

    return {
      integer: parts
        .filter(
          (part) => part.type === 'integer' || part.type === 'group',
        )
        .map((part) => part.value)
        .join(''),
      fraction: get('fraction'),
      decimalSeparator: get('decimal'),
      currency: get('currency') || currency,
    };
  };

  /**
   * Formats a standard number with thousands separators (e.g., 200,000)
   * Options allow zero-padding (e.g., 2 -> "02") and decimal control.
   */
  const formatNumber = (value: number, options?: FormatNumberOptions): string => {
    // Default padZero to true if not explicitly disabled
    const shouldPad = options?.padZero !== false;
    const minIntegerDigits = shouldPad && value >= 0 && value < 10 ? 2 : 1;
    
    try {
      return new Intl.NumberFormat(locale, {
        minimumIntegerDigits: minIntegerDigits,
        minimumFractionDigits: options?.minFractionDigits ?? 0,
        maximumFractionDigits: options?.maxFractionDigits ?? 2,
      }).format(value);
    } catch {
      return new Intl.NumberFormat('en-US', {
        minimumIntegerDigits: minIntegerDigits,
      }).format(value);
    }
  };

  return {
    formatCurrency,
    formatCompactCurrency,
    formatCurrencyParts,
    formatNumber,
    preferredCurrency,
  };
}
