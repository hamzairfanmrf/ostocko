/* eslint-disable @next/next/no-html-link-for-pages */
'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Global error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="w-20 h-20 rounded-full bg-destructive-subtle flex items-center justify-center mx-auto">
            <AlertTriangle size={48} className="text-destructive" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-muted-foreground">An unexpected error occurred. Please try again or return to the dashboard.</p>
            {process.env.NODE_ENV === 'development' && error.digest && (
              <p className="text-xs text-muted-foreground">Error ID: {error.digest}</p>
            )}
          </div>
          <div className="flex gap-3 justify-center">
            <a
              href="/app/dashboard"
              className="inline-flex h-10 px-4 items-center justify-center rounded-btn border border-border bg-transparent text-sm font-semibold"
            >
              Go to Dashboard
            </a>
            <button
              onClick={() => reset()}
              className="inline-flex h-10 px-4 items-center justify-center rounded-btn bg-primary text-primary-foreground text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
