'use client';

import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { ProfileView } from '@/components/profile/ProfileView';
import { useTranslations } from 'next-intl';

export function ProfilePage() {
  const t = useTranslations('profile');

  return (
    <PageContainer>
      <PageHeader
        title={t('title')}
        description={t('description')}
      />
      <ProfileView />
    </PageContainer>
  );
}
