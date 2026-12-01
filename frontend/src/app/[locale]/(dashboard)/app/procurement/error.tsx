'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function ProcurementError({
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
      title="Failed to load procurement data"
      description="We couldn't load your RFQ data. This might be a temporary issue."
    />
  );
}
