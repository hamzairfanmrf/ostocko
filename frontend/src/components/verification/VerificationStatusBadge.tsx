import { StatusBadge } from '@/components/shared/StatusBadge';
import type { OrganizationVerificationStatus } from '@/types/verification';
import { useTranslations } from 'next-intl';

interface VerificationStatusBadgeProps {
  status: OrganizationVerificationStatus | null;
  simplified?: boolean;
}

export function VerificationStatusBadge({
  status,
  simplified = false,
}: VerificationStatusBadgeProps) {
  const t = useTranslations('verification');

  if (simplified) {
    if (status === 'SUSPENDED') {
      return <StatusBadge variant="destructive" label={t('statusSuspended')} dot />;
    }
    const isVerified = status === 'VERIFIED';
    return (
      <StatusBadge
        variant={isVerified ? 'primary' : 'muted'}
        label={isVerified ? t('statusVerified') : t('statusUnverified')}
        dot={isVerified}
      />
    );
  }

  if (!status) {
    return <StatusBadge variant="muted" label={t('statusNotStarted')} />;
  }

  const variantMap: Record<OrganizationVerificationStatus, 'success' | 'warning' | 'destructive' | 'info' | 'muted' | 'primary'> = {
    PENDING_VERIFICATION: 'warning',
    UNDER_REVIEW: 'info',
    ACTION_REQUIRED: 'warning',
    VERIFIED: 'primary',
    SUSPENDED: 'destructive',
  };

  const labelMap: Record<OrganizationVerificationStatus, string> = {
    PENDING_VERIFICATION: t('statusPendingVerification'),
    UNDER_REVIEW: t('statusUnderReview'),
    ACTION_REQUIRED: t('statusActionRequired'),
    VERIFIED: t('statusVerified'),
    SUSPENDED: t('statusSuspended'),
  };

  return (
    <StatusBadge
      variant={variantMap[status]}
      label={labelMap[status]}
      dot
    />
  );
}
