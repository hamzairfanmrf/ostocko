'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'sonner';
import { ThemeProvider } from 'next-themes';
import { AuthProvider } from '@/lib/auth';
import { CurrencyProvider } from '@/components/providers/CurrencyProvider';
import { PaywallProvider } from '@/components/billing/PaywallProvider';
import { BrandingEffects } from '@/components/providers/BrandingProvider';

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
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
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
