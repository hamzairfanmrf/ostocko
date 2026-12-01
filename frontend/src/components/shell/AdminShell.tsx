'use client';

import { BaseShell } from './BaseShell';
import { adminNav } from '@/config/adminNav';
import { usePublicBranding } from '@/hooks/usePublicBranding';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { data: branding } = usePublicBranding();
  const platformName = branding?.platformName ?? 'Platform';
  return (
    <BaseShell variant="admin" sections={adminNav} title={`${platformName} Admin`}>
      {children}
    </BaseShell>
  );
}
