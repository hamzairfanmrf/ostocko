import { RouteGuard } from '@/components/shell/RouteGuard';
import { AdminShell } from '@/components/shell/AdminShell';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard allowedUserTypes={['PLATFORM']}>
      <AdminShell>{children}</AdminShell>
    </RouteGuard>
  );
}
