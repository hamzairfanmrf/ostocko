'use client';

import * as React from 'react';
import { useCurrencyContext } from '@/components/providers/CurrencyProvider';
import { CURRENCY_OPTIONS } from '@/constants/currencies';
import { useRouter } from 'next/navigation';
import { SearchableSelect } from '@/components/shared/SearchableSelect';

interface CurrencySelectorProps {
  size?: 'default' | 'sm';
}

export function CurrencySelector({ size = 'default' }: CurrencySelectorProps) {
  const { preferredCurrency, setPreferredCurrency, rates } = useCurrencyContext();
  const router = useRouter();

  const handleCurrencyChange = (value: string | string[]) => {
    const selected = Array.isArray(value) ? value[0] : value;
    if (selected && selected !== preferredCurrency) {
      setPreferredCurrency(selected.toUpperCase());
      router.refresh();
    }
  };

  const optionsWithRates = React.useMemo(() => {
    return CURRENCY_OPTIONS.map((c) => {
      const rate = rates[c.value];
      const rateText = rate ? String(Number(rate.toFixed(4))) : '-';
      return {
        value: c.value,
        label: `${c.label} - Rate ${rateText}`,
      };
    });
  }, [rates]);

  return (
    <SearchableSelect
      value={preferredCurrency}
      onChange={handleCurrencyChange}
      options={optionsWithRates}
      placeholder="Currency"
      searchPlaceholder="Search currency..."
      size={size}
      contentClassName="w-72"
    />
  );
}