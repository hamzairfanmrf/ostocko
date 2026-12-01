'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ActionMenuCell } from '@/components/shared/DataTable';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { SimplePageSkeleton } from '@/components/shared/skeletons';
import { SyncPlanDialog } from '@/components/billing/SyncPlanDialog';
import { useBillingPlan, useChangePlanStatus } from '@/hooks';
import { ROUTES } from '@/constants/routes';
import { PriceSection } from './PriceSection';
import { FeaturesSection } from './FeaturesSection';
import { TrialsSection } from './TrialsSection';

export default function AdminBillingPlanDetailPage() {
  const t = useTranslations('admin');
  const params = useParams<{ planId: string }>();
  const planId = params.planId ?? '';

  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<'ACTIVE' | 'INACTIVE' | null>(
    null,
  );
  const [confirmArchive, setConfirmArchive] = useState(false);

  const { data: plan, isLoading } = useBillingPlan(planId);
  const statusMutation = useChangePlanStatus();

  if (isLoading) return <SimplePageSkeleton />;

  if (!plan) {
    return (
      <PageContainer>
        <PageHeader
          title={t('billingPlanNotFound')}
          breadcrumb={[
            { label: t('title'), href: '/admin' },
            { label: t('billing'), href: '/admin/billing' },
            { label: t('plansTitle'), href: '/admin/billing/plans' },
          ]}
        />
      </PageContainer>
    );
  }

  const statusVariant =
    plan.status === 'ACTIVE'
      ? 'success'
      : plan.status === 'INACTIVE'
        ? 'warning'
        : 'muted';

  const menuActions: Array<{
    label: string;
    onClick: () => void;
    destructive?: boolean;
  }> = [];

  if (plan.status !== 'ARCHIVED') {
    if (plan.status === 'ACTIVE') {
      menuActions.push({
        label: t('syncToProvider') as string,
        onClick: () => setSyncDialogOpen(true),
      });
    }
    menuActions.push(
      plan.status === 'ACTIVE'
        ? {
            label: t('deactivatePlan') as string,
            onClick: () => setConfirmStatus('INACTIVE'),
            destructive: true,
          }
        : {
            label: t('activatePlan') as string,
            onClick: () => setConfirmStatus('ACTIVE'),
          },
    );
    menuActions.push({
      label: t('archivePlan') as string,
      onClick: () => setConfirmArchive(true),
      destructive: true,
    });
  } else {
    menuActions.push({
      label: t('restorePlan') as string,
      onClick: () => setConfirmStatus('ACTIVE'),
    });
  }

  const confirmStatusChange = () => {
    if (!confirmStatus) return;
    statusMutation.mutate(
      { id: plan.id, status: confirmStatus },
      { onSuccess: () => setConfirmStatus(null) },
    );
  };

  const confirmArchivePlan = () => {
    statusMutation.mutate(
      { id: plan.id, status: 'ARCHIVED' },
      { onSuccess: () => setConfirmArchive(false) },
    );
  };

  return (
    <PageContainer>
      <PageHeader
        title={plan.name}
        description={plan.description ?? t('plansDesc')}
        breadcrumb={[
          { label: t('title'), href: '/admin' },
          { label: t('billing'), href: '/admin/billing' },
          { label: t('plansTitle'), href: ROUTES.ADMIN_BILLING_PLANS },
          { label: plan.name },
        ]}
        backHref={ROUTES.ADMIN_BILLING_PLANS}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge variant={statusVariant} label={plan.status.toLowerCase()} dot />
            <ActionMenuCell actions={menuActions} />
          </div>
        }
      />

      <div className="space-y-6">
        <PriceSection planId={planId} />
        <FeaturesSection planId={planId} orgType={plan.organizationType} />
        <TrialsSection planId={planId} />
      </div>

      {syncDialogOpen && (
        <SyncPlanDialog plan={plan} onClose={() => setSyncDialogOpen(false)} />
      )}

      <ConfirmDialog
        isOpen={!!confirmStatus}
        onClose={() => setConfirmStatus(null)}
        onConfirm={confirmStatusChange}
        title={
          confirmStatus === 'ACTIVE'
            ? (t('activatePlan') as string)
            : (t('deactivatePlan') as string)
        }
        message={
          confirmStatus === 'ACTIVE'
            ? (t('activatePlanConfirm') as string)
            : (t('deactivatePlanConfirm') as string)
        }
        confirmLabel={
          confirmStatus === 'ACTIVE'
            ? (t('activatePlan') as string)
            : (t('deactivatePlan') as string)
        }
        variant={confirmStatus === 'ACTIVE' ? 'info' : 'danger'}
        isLoading={statusMutation.isPending}
      />

      <ConfirmDialog
        isOpen={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={confirmArchivePlan}
        title={t('archivePlan') as string}
        message={t('archivePlanConfirm') as string}
        confirmLabel={t('archivePlan') as string}
        variant="danger"
        isLoading={statusMutation.isPending}
      />
    </PageContainer>
  );
}