import { PortalLoginForm } from '@/components/auth/PortalLoginForm';
import type { Metadata } from 'next';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Sign In — ${branding.platformName}` };
}

export default function PortalLoginPage() {
  return <PortalLoginForm />;
}
