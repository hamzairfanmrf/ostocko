'use client';

import { useParams } from 'next/navigation';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { ProfileSkeleton } from '@/components/shared/skeletons';
import { OrgProfileCard } from '@/components/organization/OrgProfileCard';
import { SupplierPublicTabs } from '@/components/organization/SupplierPublicTabs';
import { usePublicOrgProfile } from '@/hooks';
import { ROUTES } from '@/constants/routes';

export default function OrganizationProfilePage() {
  const params = useParams();
  const id = params?.id as string | undefined;
  const { data: profile } = usePublicOrgProfile(id, !!id);

  if (!id) {
    return (
      <ProfileSkeleton />
    );
  }

  const isSupplier = profile?.type === 'SUPPLIER';

  return (
    <PageContainer>
      <PageHeader backHref={ROUTES.DASHBOARD} />
      <div className="space-y-6">
        <OrgProfileCard orgId={id} />
        {isSupplier && <SupplierPublicTabs orgId={id} />}
      </div>
    </PageContainer>
  );
}
