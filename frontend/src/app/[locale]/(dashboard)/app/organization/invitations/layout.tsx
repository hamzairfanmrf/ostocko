import { RouteGuard } from '@/components/shell/RouteGuard';

export default function OrganizationInvitationsLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredPermissions={['users.read']}>{children}</RouteGuard>;
}
