import { RouteGuard } from '@/components/shell/RouteGuard';
import { AppShell } from '@/components/shell/AppShell';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard allowedUserTypes={['ORGANIZATION']}>
      <AppShell>{children}</AppShell>
    </RouteGuard>
  );
}
