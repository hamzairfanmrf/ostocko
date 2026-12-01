import { RegisterForm } from '@/components/auth/RegisterForm';
import type { Metadata } from 'next';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Create Account — ${branding.platformName}` };
}

export default function RegisterPage() {
  return <RegisterForm />;
}
