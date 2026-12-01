import { useAuth } from '@/lib/auth';

export function usePermission(permission: string): boolean {
  const { can } = useAuth();
  return can(permission);
}

export function usePermissions(permissions: string[]): Record<string, boolean> {
  const { can } = useAuth();
  return permissions.reduce((acc, perm) => {
    acc[perm] = can(perm);
    return acc;
  }, {} as Record<string, boolean>);
}

export function useHasAnyPermission(permissions: string[]): boolean {
  const { can } = useAuth();
  return permissions.some((perm) => can(perm));
}

export function useHasAllPermissions(permissions: string[]): boolean {
  const { can } = useAuth();
  return permissions.every((perm) => can(perm));
}
