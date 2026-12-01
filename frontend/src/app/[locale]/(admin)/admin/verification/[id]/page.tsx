'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  useAdminVerificationDetail,
  useAdminApproveVerification,
  useAdminRequestChanges,
  useAdminSuspendOrganization,
  useAdminUnsuspendOrganization,
  useAdminVerificationHistory,
} from '@/hooks';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { SimplePageSkeleton } from '@/components/shared/skeletons';
import { FormModal } from '@/components/shared/FormModal';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { OrgProfileCard } from '@/components/organization/OrgProfileCard';
import { AdminVerificationDocumentsSheet } from '@/components/verification/AdminVerificationDocumentsSheet';
import { VerificationLogCard } from '@/components/verification/VerificationLogCard';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { toast } from '@/lib/toast';
import { ROUTES } from '@/constants/routes';
import {
  rejectVerificationSchema,
  suspendOrganizationSchema,
} from '@/schemas';

export default function AdminVerificationDetailPage() {
  const t = useTranslations('adminVerificationDetail');
  const tAdmin = useTranslations('admin');
  const tList = useTranslations('adminVerification');
  const params = useParams();
  const orgId = params?.id as string;

  const { data, isLoading, refetch } = useAdminVerificationDetail(orgId);
  const [historyPage, setHistoryPage] = useState(1);
  const [prevOrgId, setPrevOrgId] = useState(orgId);
  if (prevOrgId !== orgId) {
    setPrevOrgId(orgId);
    setHistoryPage(1);
  }
  const HISTORY_PAGE_SIZE = 5;
  const { data: historyRes, isLoading: historyLoading } =
    useAdminVerificationHistory(orgId, historyPage, HISTORY_PAGE_SIZE);
  const history = historyRes?.data ?? [];
  const historyMeta = historyRes?.meta;
  const approveMutation = useAdminApproveVerification();
  const requestChangesMutation = useAdminRequestChanges();
  const suspendMutation = useAdminSuspendOrganization();
  const unsuspendMutation = useAdminUnsuspendOrganization();

  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [showUnsuspendDialog, setShowUnsuspendDialog] = useState(false);
  const [showDocumentsSheet, setShowDocumentsSheet] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [suspendReason, setSuspendReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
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

  if (isLoading) return <SimplePageSkeleton />;

  if (!data) {
    return (
      <PageContainer>
        <PageHeader
          title={t('title')}
          breadcrumb={[
            { label: tAdmin('title'), href: '/admin' },
            { label: tList('title'), href: ROUTES.ADMIN_VERIFICATION },
            { label: t('title') },
          ]}
        />
        <div className="text-muted-foreground">{t('notFound')}</div>
      </PageContainer>
    );
  }

  const { organization: org, verification, policy } = data;

  const handleApprove = async () => {
    try {
      await approveMutation.mutateAsync(orgId);
      toast.success(t('approveSuccess'));
      setShowApproveDialog(false);
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('approveError'));
    }
  };

  const handleReject = async () => {
    const parsed = rejectVerificationSchema.safeParse({ reason: rejectReason });
    if (!parsed.success) {
      setRejectError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    setRejectError(null);
    try {
      await requestChangesMutation.mutateAsync({
        organizationId: orgId,
        reason: parsed.data.reason || undefined,
      });
      toast.success(t('requestChangesSuccess'));
      setShowRejectModal(false);
      setRejectReason('');
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('requestChangesError'));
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
        organizationId: orgId,
        reason: parsed.data.reason,
      });
      toast.success(t('suspendSuccess'));
      setShowSuspendModal(false);
      setSuspendReason('');
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('suspendError'));
    }
  };

  const handleUnsuspend = async () => {
    try {
      await unsuspendMutation.mutateAsync(orgId);
      toast.success(t('unsuspendSuccess'));
      setShowUnsuspendDialog(false);
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('unsuspendError'));
    }
  };

  const isActionRequired = verification?.status === 'ACTION_REQUIRED';
  const isSuspended = verification?.status === 'SUSPENDED';
  const isVerified = verification?.status === 'VERIFIED';

  const handleVerifyOrganization = async () => {
    try {
      await approveMutation.mutateAsync(orgId);
      toast.success(t('approveSuccess'));
      setShowDocumentsSheet(false);
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('approveError'));
    }
  };

  const handleRequestChangesFromSheet = async (reason?: string) => {
    try {
      await requestChangesMutation.mutateAsync({
        organizationId: orgId,
        reason,
      });
      toast.success(t('requestChangesSuccess'));
      setShowDocumentsSheet(false);
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('requestChangesError'));
    }
  };

  const handleSuspendFromSheet = async (reason: string) => {
    try {
      await suspendMutation.mutateAsync({ organizationId: orgId, reason });
      toast.success(t('suspendSuccess'));
      setShowDocumentsSheet(false);
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('suspendError'));
    }
  };

  const menuItems = [
    { label: t('menuViewDocuments'), onClick: () => setShowDocumentsSheet(true) },
    ...(!isSuspended && !isActionRequired && !isVerified
      ? [{ label: t('menuReject'), onClick: () => setShowRejectModal(true), destructive: true }]
      : []),
    isSuspended
      ? { label: t('menuUnsuspend'), onClick: () => setShowUnsuspendDialog(true) }
      : { label: t('menuSuspend'), onClick: () => setShowSuspendModal(true), destructive: true },
    ...(!isSuspended && !isVerified
      ? [{ label: t('menuApprove'), onClick: () => setShowApproveDialog(true) }]
      : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        title={org.name}
        description={t('subtitle')}
        breadcrumb={[
          { label: tAdmin('title'), href: '/admin' },
          { label: tList('title'), href: ROUTES.ADMIN_VERIFICATION },
          { label: org.name },
        ]}
        backHref={ROUTES.ADMIN_VERIFICATION}
        actions={
          <span className="relative">
            <button
              ref={menuButtonRef}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className="p-1.5 rounded-md transition-colors text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t('actionsMenu')}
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

      {/* Organization Profile */}
      <OrgProfileCard orgId={orgId} />

      <div className="mt-6">
        <VerificationLogCard
          history={history}
          total={historyMeta?.total ?? 0}
          totalPages={historyMeta?.totalPages ?? 1}
          page={historyPage}
          pageSize={HISTORY_PAGE_SIZE}
          isLoading={historyLoading}
          onPageChange={setHistoryPage}
        />
      </div>

      {/* Confirm Approve */}
      <ConfirmDialog
        isOpen={showApproveDialog}
        onClose={() => setShowApproveDialog(false)}
        onConfirm={handleApprove}
        title={t('confirmApprove')}
        message={t('confirmApproveDesc')}
        confirmLabel={t('menuApprove')}
        isLoading={approveMutation.isPending}
      />

      {/* Confirm Unsuspend */}
      <ConfirmDialog
        isOpen={showUnsuspendDialog}
        onClose={() => setShowUnsuspendDialog(false)}
        onConfirm={handleUnsuspend}
        title={t('confirmUnsuspend')}
        message={t('confirmUnsuspendDesc')}
        confirmLabel={t('unsuspend')}
        isLoading={unsuspendMutation.isPending}
      />

      {/* Reject Verification Modal */}
      {showRejectModal && (
        <FormModal
          onClose={() => {
            setShowRejectModal(false);
            setRejectReason('');
            setRejectError(null);
          }}
          title={t('rejectTitle')}
          onSubmit={handleReject}
          isSubmitting={requestChangesMutation.isPending}
          submitLabel={t('rejectSubmit')}
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('rejectDesc')}</p>
            <div>
              <FormTextarea
                label={t('rejectReasonLabel')}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={4}
                placeholder={t('rejectReasonPlaceholder')}
                error={rejectError ?? undefined}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {t('rejectReasonOptional')}
              </p>
            </div>
          </div>
        </FormModal>
      )}

      {/* Suspend Organization Modal */}
      {showSuspendModal && (
        <FormModal
          onClose={() => {
            setShowSuspendModal(false);
            setSuspendReason('');
            setSuspendError(null);
          }}
          title={t('suspend')}
          onSubmit={handleSuspend}
          isSubmitting={suspendMutation.isPending}
          submitLabel={t('suspend')}
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('suspendDesc')}</p>
            <div>
              <FormTextarea
                label={t('rejectReasonLabel')}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                rows={4}
                placeholder={t('rejectReasonPlaceholder')}
                error={suspendError ?? undefined}
              />
            </div>
          </div>
        </FormModal>
      )}

      {/* Documents Review Sheet */}
      {showDocumentsSheet && (
        <AdminVerificationDocumentsSheet
          isOpen={showDocumentsSheet}
          onClose={() => setShowDocumentsSheet(false)}
          orgId={orgId}
          verification={verification}
          policy={policy}
          onReviewed={() => void refetch()}
          onVerifyOrganization={handleVerifyOrganization}
          isVerifying={approveMutation.isPending}
          onRequestChanges={handleRequestChangesFromSheet}
          isRequestingChanges={requestChangesMutation.isPending}
          onSuspend={handleSuspendFromSheet}
          isSuspending={suspendMutation.isPending}
        />
      )}
    </PageContainer>
  );
}
