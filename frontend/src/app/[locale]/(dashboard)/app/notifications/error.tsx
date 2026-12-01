'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function NotificationsError({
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
      title="Failed to load notifications"
      description="We couldn't load your notifications. This might be a temporary issue."
    />
  );
}
