'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function AdminUsersError({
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
      title="Failed to load users"
      description="We couldn't load user data. This might be a temporary issue."
    />
  );
}
