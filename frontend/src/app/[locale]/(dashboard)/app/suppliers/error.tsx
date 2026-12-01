'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function SuppliersError({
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
      title="Failed to load suppliers"
      description="We couldn't load supplier data. This might be a temporary issue."
    />
  );
}
