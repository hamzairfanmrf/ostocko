'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function AdminError({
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
      title="Failed to load admin panel"
      description="We couldn't load the admin panel. This might be a temporary issue."
    />
  );
}
