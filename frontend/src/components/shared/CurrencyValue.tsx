'use client';

import { useFormatters } from '@/hooks/useFormatters';
import { cn } from '@/lib/utils';

interface CurrencyValueProps {
  value: number;
  originalCurrency?: string | null;
  className?: string;
  decimalsClassName?: string;
  currencyClassName?: string;
}

/**
 * Renders a currency amount with the integer part at full size, decimals
 * reduced and the currency code after it on the right — so large amounts
 * like "AED 27,665.82" don't stretch across the card.
 */
export function CurrencyValue({
  value,
  originalCurrency,
  className,
  decimalsClassName,
  currencyClassName,
}: CurrencyValueProps) {
  const { formatCurrencyParts } = useFormatters();
  const parts = formatCurrencyParts(value, originalCurrency);

  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span>{parts.integer}</span>
      {parts.fraction && (
        <span className={cn("align-baseline text-[0.6em] opacity-80", decimalsClassName)}>
          {parts.decimalSeparator}
          {parts.fraction}
        </span>
      )}
      <span className={cn("ms-1.5 align-baseline text-[0.45em] font-semibold uppercase tracking-wide text-muted-foreground", currencyClassName)}>
        {parts.currency}
      </span>
    </span>
  );
}