'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'sonner';
import { ThemeProvider } from 'next-themes';
import { AuthProvider } from '@/lib/auth';
import { CurrencyProvider } from '@/components/providers/CurrencyProvider';
import { PaywallProvider } from '@/components/billing/PaywallProvider';
import { BrandingEffects } from '@/components/providers/BrandingProvider';

// next-themes renders a small inline <script> that applies the saved theme
// before the page paints. It must run in the server-rendered HTML, but when
// React renders this tree again in the browser (e.g. after switching
// language) it reports "Encountered a script tag while rendering". Marking
// the client-side copy as inert data keeps the first-paint behaviour and
// silences the error; the theme itself is then kept in sync by the provider.
const themeScriptProps =
  typeof window === 'undefined' ? undefined : ({ type: 'application/json' } as const);

export function Providers({ 
  children,
  rates
}: { 
  children: React.ReactNode;
  rates: Record<string, number>;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem scriptProps={themeScriptProps}>
        <AuthProvider>
          <CurrencyProvider rates={rates}>
            <BrandingEffects />
            {children}
            <PaywallProvider />
            <Toaster
              position="top-right"
              gap={12}
              visibleToasts={5}
              offset={16}
              mobileOffset={12}
            />
          </CurrencyProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
