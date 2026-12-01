'use client';

import { Skeleton } from './Skeleton';

/**
 * @deprecated Use `Skeleton` from '@/components/shared/Skeleton' instead.
 * Kept for backward compat — thin alias to the unified primitive so all
 * skeletons share the same token (.animate-shimmer in globals.css).
 */
interface LoadingSkeletonProps {
  className?: string;
}

export function LoadingSkeleton({ className = '' }: LoadingSkeletonProps) {
  return <Skeleton className={className} />;
}
