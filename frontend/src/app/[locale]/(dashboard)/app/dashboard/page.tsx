'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DashboardSkeleton } from '@/components/shared/skeletons';
import { ORG_TYPES } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { useTranslations } from 'next-intl';

// Import dashboard components
import PharmacyDashboard from '@/components/dashboard/PharmacyDashboard';
import SupplierDashboard from '@/components/dashboard/SupplierDashboard';

export default function OrganizationDashboardPage() {
  const t = useTranslations('dashboard');
  const { user, isLoading, can } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && user && !can('reports.read')) {
      router.replace(ROUTES.PROCUREMENT);
    }
  }, [isLoading, user, can, router]);

  if (isLoading) return <DashboardSkeleton />;

  if (!user?.organization || !can('reports.read')) {
    return null;
  }

  const orgType = user.organization.type;

  // Render appropriate dashboard based on organization type
  if (orgType?.toUpperCase() === ORG_TYPES.PHARMACY) {
    return <PharmacyDashboard />;
  }

  if (orgType?.toUpperCase() === ORG_TYPES.SUPPLIER) {
    return <SupplierDashboard />;
  }

  // Fallback for unknown organization types
  return (
    <PageContainer>
      <PageHeader
        title={t('welcome')}
        description={t('unknownOrgType', { type: orgType ?? '' })}
      />
    </PageContainer>
  );
}
