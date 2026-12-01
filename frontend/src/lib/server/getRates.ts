import { cache } from 'react';
import { getExchangeRates } from '@xupytersolutions/common';

export type ExchangeRates = Record<string, number>;

export const getRates = cache(async (baseCode = 'USD'): Promise<ExchangeRates> => {
  try {
    return await getExchangeRates(baseCode);
  } catch {
    return { [baseCode.toUpperCase()]: 1 };
  }
});