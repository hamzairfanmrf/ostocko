'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ProfileSkeleton } from '@/components/shared/skeletons';
import { FormModal } from '@/components/shared/FormModal';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { FormTextarea } from '@/components/shared/FormTextarea';
import {
  useOrganization,
  useAdminVerificationDetail,
  useAdminApproveVerification,
  useAdminSuspendOrganization,
  useAdminUnsuspendOrganization,
} from '@/hooks';
import { ROUTES } from '@/constants/routes';
import { suspendOrganizationSchema } from '@/schemas';
import { OrgProfileCard } from '@/components/organization/OrgProfileCard';
import { PendingIntentCard } from '@/components/billing/PendingIntentCard';
import { toast } from '@/lib/toast';

export default function AdminOrganizationDetailPage() {
  const t = useTranslations('admin');
  const tVerification = useTranslations('adminVerificationDetail');
  const params = useParams<{ id: string }>();
  const organizationId = params.id ?? '';

  const { data: organization, isLoading } = useOrganization(organizationId);
  const { data: verificationData, refetch: refetchVerification } =
    useAdminVerificationDetail(organizationId);
  const suspendMutation = useAdminSuspendOrganization();
  const unsuspendMutation = useAdminUnsuspendOrganization();
  const approveMutation = useAdminApproveVerification();

  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [showUnsuspendDialog, setShowUnsuspendDialog] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuStyles, setMenuStyles] = useState<React.CSSProperties>({});
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen || !menuButtonRef.current) return;
    const rect = menuButtonRef.current.getBoundingClientRect();
    setMenuStyles({
      position: 'fixed',
      top: rect.bottom + 4,
      right: Math.max(window.innerWidth - rect.right, 16),
      width: 'max-content',
      zIndex: 9999,
    });
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      setMenuOpen(false);
    };
    document.addEventListener('click', handler);
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('click', handler);
      document.removeEventListener('keydown', handler);
    };
  }, [menuOpen]);

  if (isLoading) return <ProfileSkeleton />;

  if (!organization) {
    return (
      <PageContainer>
        <PageHeader
          title={t('organizationNotFound')}
          breadcrumb={[
            { label: t('title'), href: '/admin' },
            { label: t('organizationsTitle'), href: ROUTES.ADMIN_ORGANIZATIONS },
          ]}
        />
      </PageContainer>
    );
  }

  const isSuspended = verificationData?.verification?.status === 'SUSPENDED';
  const isVerified = verificationData?.verification?.status === 'VERIFIED';

  const handleApprove = async () => {
    try {
      await approveMutation.mutateAsync(organizationId);
      toast.success(tVerification('approveSuccess'));
      await refetchVerification();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tVerification('approveError'));
    }
  };

  const handleSuspend = async () => {
    const parsed = suspendOrganizationSchema.safeParse({ reason: suspendReason });
    if (!parsed.success) {
      setSuspendError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    setSuspendError(null);
    try {
      await suspendMutation.mutateAsync({
        organizationId,
        reason: parsed.data.reason,
      });
      toast.success(tVerification('suspendSuccess'));
      setShowSuspendModal(false);
      setSuspendReason('');
      await refetchVerification();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tVerification('suspendError'));
    }
  };

  const handleUnsuspend = async () => {
    try {
      await unsuspendMutation.mutateAsync(organizationId);
      toast.success(tVerification('unsuspendSuccess'));
      setShowUnsuspendDialog(false);
      await refetchVerification();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tVerification('unsuspendError'));
    }
  };

  const effectiveStatus = isSuspended ? 'SUSPENDED' : organization.status;
  const statusVariant =
    effectiveStatus === 'ACTIVE'
      ? 'success'
      : effectiveStatus === 'PENDING_APPROVAL'
        ? 'warning'
        : 'destructive';

  const menuItems = [
    ...(!isVerified && !isSuspended ? [{ label: tVerification('menuApprove'), onClick: handleApprove, destructive: false }] : []),
    ...(isSuspended
      ? [{ label: tVerification('menuUnsuspend'), onClick: () => setShowUnsuspendDialog(true), destructive: false }]
      : [{ label: tVerification('menuSuspend'), onClick: () => setShowSuspendModal(true), destructive: true }]),
  ];

  return (
    <PageContainer>
      <PageHeader
        backHref={ROUTES.ADMIN_ORGANIZATIONS}
        actions={
          <span className="relative flex items-center gap-2">
            <StatusBadge
              variant={statusVariant}
              label={effectiveStatus.toLowerCase().replace('_', ' ')}
              dot
            />
            <button
              ref={menuButtonRef}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className="p-1.5 rounded-md transition-colors text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={tVerification('actionsMenu')}
            >
              <MoreHorizontal size={16} />
            </button>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-[9998]"
                  onClick={() => setMenuOpen(false)}
                />
                {typeof window !== 'undefined' &&
                  createPortal(
                    <div
                      style={menuStyles}
                      className="w-max bg-card border border-border rounded-card shadow-lg py-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {menuItems.map((item, i) => (
                        <button
                          key={i}
                          className={`w-full text-left px-3.5 py-2 text-sm whitespace-nowrap transition-colors ${
                            item.destructive
                              ? 'text-destructive hover:bg-destructive/10'
                              : 'text-foreground hover:bg-muted/50'
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            item.onClick();
                            setMenuOpen(false);
                          }}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>,
                    document.body,
                  )}
              </>
            )}
          </span>
        }
      />

      <div className="space-y-6">
        <OrgProfileCard orgId={organizationId} />
        <PendingIntentCard organizationId={organization.id} />
      </div>

      {/* Suspend Organization Modal */}
      {showSuspendModal && (
        <FormModal
          onClose={() => {
            setShowSuspendModal(false);
            setSuspendReason('');
            setSuspendError(null);
          }}
          title={tVerification('suspend')}
          onSubmit={handleSuspend}
          isSubmitting={suspendMutation.isPending}
          submitLabel={tVerification('suspend')}
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{tVerification('suspendDesc')}</p>
            <div>
              <FormTextarea
                label={tVerification('rejectReasonLabel')}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                rows={4}
                placeholder={tVerification('rejectReasonPlaceholder')}
                error={suspendError ?? undefined}
              />
            </div>
          </div>
        </FormModal>
      )}

      {/* Confirm Unsuspend */}
      <ConfirmDialog
        isOpen={showUnsuspendDialog}
        onClose={() => setShowUnsuspendDialog(false)}
        onConfirm={handleUnsuspend}
        title={tVerification('confirmUnsuspend')}
        message={tVerification('confirmUnsuspendDesc')}
        confirmLabel={tVerification('unsuspend')}
        isLoading={unsuspendMutation.isPending}
      />
    </PageContainer>
  );
}