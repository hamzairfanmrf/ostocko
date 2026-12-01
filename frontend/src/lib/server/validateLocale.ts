import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';

export function validateLocale(locale: string) {
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }
}
