import { Suspense } from 'react';
import { ConfirmEmailForm } from '@/components/auth/ConfirmEmailForm';
import type { Metadata } from 'next';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Confirm Email — ${branding.platformName}` };
}

export default function ConfirmEmailByEmailPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmEmailForm />
    </Suspense>
  );
}
