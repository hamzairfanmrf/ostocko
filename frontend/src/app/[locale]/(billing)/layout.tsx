import { RouteGuard } from '@/components/shell/RouteGuard';
import { PublicLayout } from '@/components/public/PublicLayout';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export default async function BillingLayout({ children }: { children: React.ReactNode }) {
  const branding = await getPublicBranding();

  return (
    <RouteGuard
      allowedUserTypes={['ORGANIZATION']}
      requiredPermissions={['billing.subscription.read']}
    >
      <PublicLayout supportPhone={branding.supportPhone} platformName={branding.platformName}>
        {children}
      </PublicLayout>
    </RouteGuard>
  );
}
