import type * as React from 'react';

const messages: Record<string, Record<string, string>> = {
  phone: {
    countryLabel: 'Country',
    inputLabel: 'Phone number',
    invalidNumber: 'Please enter a valid phone number',
    searchCountry: 'Search country...',
  },
};

export function useTranslations(namespace: string) {
  const dict = messages[namespace] ?? {};
  return (key: string): string => dict[key] ?? key;
}

export function useLocale(): string {
  return 'en';
}

export function NextIntlClientProvider({ children }: { children: React.ReactNode }) {
  return children;
}