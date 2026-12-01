'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function AdminSettingsError({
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
      title="Failed to load settings"
      description="We couldn't load platform settings. This might be a temporary issue."
    />
  );
}
