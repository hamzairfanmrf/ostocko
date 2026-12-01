'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { RfqWizard } from '@/components/procurement/RfqWizard';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { useEntitlementCheck } from '@/hooks/usePaywall';
import { useAuth } from '@/lib/auth';
import { ROUTES } from '@/constants/routes';

export default function NewProcurementPage() {
  const router = useRouter();
  const t = useTranslations('procurement');
  const { user, isLoading, can } = useAuth();
  const { data: entitlement } = useEntitlementCheck('rfq');

  const isBlocked = entitlement ? !entitlement.allowed || entitlement.limitReached : false;
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && user && !can('rfq.create')) {
      router.replace(ROUTES.PROCUREMENT);
    }
  }, [isLoading, user, can, router]);

  useEffect(() => {
    if (isBlocked) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setModalOpen(true);
    }
  }, [isBlocked]);

  if (!isLoading && user && !can('rfq.create')) {
    return null;
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('newRequest')}
        description={t('description')}
        backHref={ROUTES.PROCUREMENT}
        breadcrumb={[
          { label: t('title'), href: ROUTES.PROCUREMENT },
          { label: t('newRequest') },
        ]}
      />

      <RfqWizard />

      <PaywallModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          router.push(ROUTES.PROCUREMENT);
        }}
        feature="rfq"
        intent="create"
      />
    </PageContainer>
  );
}
