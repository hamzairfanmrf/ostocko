'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function OrganizationError({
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
      title="Failed to load organization data"
      description="We couldn't load your organization information. This might be a temporary issue."
    />
  );
}
