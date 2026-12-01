import { AdminLoginForm } from '@/components/auth/AdminLoginForm';
import type { Metadata } from 'next';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Admin Sign In — ${branding.platformName}` };
}

export default function AdminLoginPage() {
  return <AdminLoginForm />;
}
