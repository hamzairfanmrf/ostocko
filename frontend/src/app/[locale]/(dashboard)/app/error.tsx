'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function DashboardError({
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
      title="Failed to load dashboard"
      description="We couldn't load your dashboard data. This might be a temporary issue."
    />
  );
}
