'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function AdminOrganizationsError({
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
      title="Failed to load organizations"
      description="We couldn't load organization data. This might be a temporary issue."
    />
  );
}
