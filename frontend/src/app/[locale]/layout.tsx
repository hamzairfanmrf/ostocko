import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import '../globals.css';
import { Providers } from '@/components/providers/Providers';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { TopLoader } from '@/components/shared/TopLoader';
import { getRates } from '@/lib/server/getRates';
import { fontVariables } from '@/constants/fonts';
import { buildBrandingMetadata } from '@/lib/server/buildMetadata';
import { validateLocale } from '@/lib/server/validateLocale';

export const generateMetadata = buildBrandingMetadata;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  validateLocale(locale);
  const messages = await getMessages();
  const rates = await getRates('USD');

  return (
    <html lang={locale} className={`${fontVariables} antialiased`} suppressHydrationWarning>
      <body suppressHydrationWarning className="bg-background text-foreground">
        <TopLoader />
        <ErrorBoundary>
          <NextIntlClientProvider messages={messages}>
            <Providers rates={rates}>{children}</Providers>
          </NextIntlClientProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
