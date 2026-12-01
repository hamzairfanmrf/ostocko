'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function QuotationsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError
      error={error}
      reset={reset}
      title="Failed to load quotations"
      description="We couldn't load your quotation data. This might be a temporary issue."
    />
  );
}
