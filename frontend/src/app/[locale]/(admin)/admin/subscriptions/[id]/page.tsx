'use client';

import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { SimplePageSkeleton } from '@/components/shared/skeletons';
import { OrgIdentityPopover } from '@/components/organization/OrgIdentityPopover';
import { useAdminSubscription } from '@/hooks';
import { ROUTES } from '@/constants/routes';
import { OrgProfileCard } from '@/components/organization/OrgProfileCard';
import { SubscriptionDetailsCard } from './SubscriptionDetailsCard';
import { FeaturesCard } from './FeaturesCard';
import { HistoryCard } from './HistoryCard';
import { SubscriptionActions } from './SubscriptionActions';

export default function AdminSubscriptionDetailPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const params = useParams<{ id: string }>();
  const subscriptionId = params.id ?? '';

  const { data: subscription, isLoading } = useAdminSubscription(subscriptionId);

  if (isLoading) return <SimplePageSkeleton />;

  if (!subscription) {
    return (
      <PageContainer>
        <PageHeader
          title={t('subscriptionNotFound')}
          breadcrumb={[
            { label: t('title'), href: '/admin' },
            { label: t('subscriptionsTitle'), href: ROUTES.ADMIN_BILLING_SUBSCRIPTIONS },
          ]}
        />
      </PageContainer>
    );
  }

  const statusVariant =
    subscription.status === 'ACTIVE'
      ? 'success'
      : subscription.status === 'TRIALING'
        ? 'info'
        : subscription.status === 'PAST_DUE'
          ? 'warning'
          : 'destructive';

  return (
    <PageContainer>
      <PageHeader
        title={
          <OrgIdentityPopover
            orgId={subscription.organization.id}
            name={subscription.organization.name}
            href={ROUTES.ADMIN_ORGANIZATION_DETAIL(subscription.organization.id)}
          >
            <span>{subscription.organization.name}</span>
          </OrgIdentityPopover>
        }
        description={`${subscription.plan.name} subscription`}
        breadcrumb={[
          { label: t('title'), href: '/admin' },
          { label: t('subscriptionsTitle'), href: ROUTES.ADMIN_BILLING_SUBSCRIPTIONS },
          { label: subscription.organization.name },
        ]}
        backHref={ROUTES.ADMIN_BILLING_SUBSCRIPTIONS}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-3">
            <SubscriptionActions subscription={subscription} />
            <StatusBadge
              variant={statusVariant}
              label={subscription.status.toLowerCase().replace('_', ' ')}
              dot
            />
          </div>
        }
      />

      <div className="space-y-6">
        <OrgProfileCard orgId={subscription.organization.id} />
        <SubscriptionDetailsCard subscription={subscription} t={t} />
        <FeaturesCard
          features={subscription.plan.features}
          organizationId={subscription.organization.id}
          t={t}
          tCommon={tCommon}
        />
        <HistoryCard history={subscription.history} t={t} />
      </div>
    </PageContainer>
  );
}
