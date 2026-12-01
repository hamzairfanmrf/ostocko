'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from '@/i18n/routing';
import { useAuth, isOrganizationSuspended } from '@/lib/auth';
import { ROUTES } from '@/constants/routes';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';

interface RouteGuardProps {
  children: React.ReactNode;
  allowedUserTypes?: Array<'PLATFORM' | 'ORGANIZATION'>;
  requiredPermissions?: string[];
}

export function RouteGuard({ children, allowedUserTypes, requiredPermissions }: RouteGuardProps) {
  const { user, isLoading, isAuthenticated, can } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      const loginRoute = pathname.startsWith('/admin') ? ROUTES.ADMIN_LOGIN : ROUTES.PORTAL_LOGIN;
      router.replace(loginRoute);
      return;
    }

    if (isOrganizationSuspended(user)) {
      router.replace(ROUTES.SUSPENDED);
      return;
    }

    if (allowedUserTypes && user && !allowedUserTypes.includes(user.userType)) {
      if (user.userType === 'PLATFORM') {
        router.replace(ROUTES.ADMIN_DASHBOARD);
      } else {
        router.replace(ROUTES.DASHBOARD);
      }
      return;
    }

    if (requiredPermissions && user) {
      const missing = requiredPermissions.filter(p => !can(p));
      if (missing.length > 0) {
        if (user.userType === 'PLATFORM') {
          router.replace(ROUTES.ADMIN_DASHBOARD);
        } else {
          router.replace(ROUTES.DASHBOARD);
        }
      }
    }
  }, [isLoading, isAuthenticated, user, allowedUserTypes, requiredPermissions, can, router, pathname]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) return null;

  if (isOrganizationSuspended(user)) return null;

  if (allowedUserTypes && user && !allowedUserTypes.includes(user.userType)) return null;

  if (requiredPermissions && user) {
    const missing = requiredPermissions.filter(p => !can(p));
    if (missing.length > 0) return null;
  }

  return <>{children}</>;
}
