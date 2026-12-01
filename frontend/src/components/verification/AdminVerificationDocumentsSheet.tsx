'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ClipboardCheck,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { Stepper } from '@/components/shared/Stepper';
import {
  useAdminUploadVerificationDocument,
  useAdminReviewVerificationDocument,
  getAdminVerificationDocumentUrl,
} from '@/hooks';
import {
  FilePreviewModal,
  truncateFileName,
} from '@/components/shared/FilePreviewModal';
import { FileTypeIcon, isImageMime } from '@/components/shared/FileTypeIcon';
import { toast } from '@/lib/toast';
import type {
  AdminVerificationDetail,
  AdminVerificationResponse,
  VerificationDocumentType,
} from '@/types/verification';
import { api } from '@/lib/api';
import {
  rejectVerificationSchema,
  suspendOrganizationSchema,
} from '@/schemas';

interface AdminVerificationDocumentsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  orgId: string;
  verification: AdminVerificationDetail | null;
  policy: AdminVerificationResponse['policy'] | null;
  onReviewed?: () => void;
  onVerifyOrganization?: () => Promise<void> | void;
  isVerifying?: boolean;
  onRequestChanges?: (reason?: string) => Promise<void> | void;
  isRequestingChanges?: boolean;
  onSuspend?: (reason: string) => Promise<void> | void;
  isSuspending?: boolean;
}

interface DocStep {
  documentType: VerificationDocumentType;
  label: string;
  requirement: 'REQUIRED' | 'OPTIONAL' | null;
  id: string | null;
  documentNumber: string | null;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  reviewStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  rejectionReason: string | null;
}

type ReviewAction = 'PENDING' | 'APPROVE' | 'REJECT';

type FinalDecision = 'VERIFY' | 'REJECT' | 'BLOCK' | 'PENDING';

function actionForStatus(status: DocStep['reviewStatus']): ReviewAction {
  if (status === 'APPROVED') return 'APPROVE';
  if (status === 'REJECTED') return 'REJECT';
  return 'PENDING';
}

/**
 * Admin document review sheet. Mirrors the org-facing VerificationSheet
 * step-one layout (one step per document type). The admin can preview an
 * uploaded file, upload a replacement on the org's behalf, decide per
 * document (approve / reject with an optional message / leave pending), then
 * review the full submission and verify the organization.
 */
export function AdminVerificationDocumentsSheet({
  isOpen,
  onClose,
  orgId,
  verification,
  policy,
  onReviewed,
  onVerifyOrganization,
  isVerifying,
  onRequestChanges,
  isRequestingChanges,
  onSuspend,
  isSuspending,
}: AdminVerificationDocumentsSheetProps) {
  const t = useTranslations('adminVerificationDetail');

  const uploadMutation = useAdminUploadVerificationDocument(orgId);
  const reviewMutation = useAdminReviewVerificationDocument(orgId);

  const docSteps = useMemo<DocStep[]>(() => {
    if (!verification || !policy) return [];
    return policy.documents.map((d) => {
        const doc = verification.documents.find(
          (x) => x.documentType === d.documentType,
        );
        return {
          documentType: d.documentType as VerificationDocumentType,
          label: doc?.label ?? d.label,
          requirement: d.requirement,
          id: doc?.id ?? null,
          documentNumber: doc?.documentNumber ?? null,
          fileName: doc?.fileName ?? null,
          fileSize: doc?.fileSize ?? null,
          mimeType: doc?.mimeType ?? null,
          reviewStatus: doc?.reviewStatus ?? null,
          rejectionReason: doc?.rejectionReason ?? null,
        };
      });
  }, [verification, policy]);

  const [activeStep, setActiveStep] = useState(0);
  const [reviewAction, setReviewAction] = useState<ReviewAction>('PENDING');
  const [rejectionMessage, setRejectionMessage] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [finalDecision, setFinalDecision] = useState<FinalDecision>('PENDING');
  const [finalReason, setFinalReason] = useState('');
  const [finalError, setFinalError] = useState<string | null>(null);

  const isSuspended = verification?.status === 'SUSPENDED';

  const isReviewStep = activeStep === docSteps.length;
  const activeDoc = activeStep < docSteps.length ? docSteps[activeStep] : undefined;
  const isLastDoc = activeStep === docSteps.length - 1;

  // Default final decision from the per-document review state: all approved →
  // verify, any rejected → reject, otherwise keep pending. BLOCK is never the
  // default — it must be picked explicitly.
  const defaultDecision = useMemo<FinalDecision>(() => {
    if (docSteps.length > 0 && docSteps.every((d) => d.reviewStatus === 'APPROVED')) {
      return 'VERIFY';
    }
    if (docSteps.some((d) => d.reviewStatus === 'REJECTED')) return 'REJECT';
    return 'PENDING';
  }, [docSteps]);

  if (!isOpen) return null;

  const goToStep = (step: number) => {
    setActiveStep(step);
    setRejectionMessage('');
    setReviewAction(actionForStatus(docSteps[step]?.reviewStatus));
    if (step === docSteps.length) {
      setFinalDecision(defaultDecision);
      setFinalReason('');
      setFinalError(null);
    }
  };

  const handleFile = async (documentType: VerificationDocumentType, file: File) => {
    setUploadingDoc(documentType);
    try {
      await uploadMutation.mutateAsync({ documentType, file });
      toast.success(t('documentUploaded'));
      onReviewed?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('uploadError'));
    } finally {
      setUploadingDoc(null);
    }
  };

  const doReview = async (
    action: 'APPROVE' | 'REJECT',
    documentId: string | null,
    reason?: string,
  ) => {
    setReviewing(true);
    try {
      if (documentId) {
        await reviewMutation.mutateAsync({ documentId, dto: { action, reason } });
        toast.success(action === 'APPROVE' ? t('docApproved') : t('docRejected'));
      }
      setRejectionMessage('');
      onReviewed?.();
      goToStep(isLastDoc ? docSteps.length : activeStep + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('reviewError'));
    } finally {
      setReviewing(false);
    }
  };

  const handleNextAction = () => {
    if (isSuspended || reviewAction === 'PENDING') {
      goToStep(isLastDoc ? docSteps.length : activeStep + 1);
      return;
    }
    // The document already carries this decision — nothing to persist, just
    // advance. Avoids re-calling the review API on an already-reviewed doc.
    const alreadyApplied =
      (reviewAction === 'APPROVE' && activeDoc?.reviewStatus === 'APPROVED') ||
      (reviewAction === 'REJECT' && activeDoc?.reviewStatus === 'REJECTED');
    if (alreadyApplied) {
      goToStep(isLastDoc ? docSteps.length : activeStep + 1);
      return;
    }
    void doReview(
      reviewAction,
      activeDoc?.id ?? null,
      reviewAction === 'REJECT' ? rejectionMessage || undefined : undefined,
    );
  };

  const handleFinalize = async () => {
    if (finalDecision === 'PENDING') {
      onClose();
      return;
    }
    if (finalDecision === 'BLOCK') {
      const parsed = suspendOrganizationSchema.safeParse({ reason: finalReason });
      if (!parsed.success) {
        setFinalError(parsed.error.issues[0]?.message ?? null);
        return;
      }
      setFinalError(null);
      await onSuspend?.(parsed.data.reason);
      return;
    }
    if (finalDecision === 'REJECT') {
      const parsed = rejectVerificationSchema.safeParse({ reason: finalReason });
      if (!parsed.success) {
        setFinalError(parsed.error.issues[0]?.message ?? null);
        return;
      }
      setFinalError(null);
      await onRequestChanges?.(parsed.data.reason || undefined);
      return;
    }
    await onVerifyOrganization?.();
  };

  return (
    <AdminSheetShell isOpen={isOpen} onClose={onClose} title={t('documentsSheetTitle')}>
      {docSteps.length === 0 ? (
        <div className="px-6 py-6 overflow-y-auto">
          <p className="text-sm text-muted-foreground">{t('noEnabledDocuments')}</p>
        </div>
      ) : (
        <>
          <Stepper
            steps={[
              ...docSteps.map((s) => ({ key: s.documentType, label: s.label })),
              {
                key: 'review',
                label: t('reviewStepLabel'),
                icon: <ClipboardCheck size={18} />,
              },
            ]}
            current={activeStep}
            onStepClick={goToStep}
          />

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
            {isReviewStep ? (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-foreground">
                    {t('reviewStepTitle')}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('reviewStepDesc')}
                  </p>
                </div>

                <div className="space-y-3">
                  {docSteps.map((step) => (
                    <div
                      key={step.documentType}
                      className="rounded-lg border border-border p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-foreground">
                          {step.label}
                        </p>
                        <DocReviewBadge
                          status={step.reviewStatus ?? 'PENDING'}
                          t={t}
                        />
                      </div>
                      {step.reviewStatus === 'REJECTED' && step.rejectionReason && (
                        <p className="text-xs text-destructive">
                          {step.rejectionReason}
                        </p>
                      )}
                      {step.reviewStatus === 'APPROVED' && (
                        <p className="text-xs text-success">
                          {t('docApproved')}
                        </p>
                      )}
                      {!step.reviewStatus || step.reviewStatus === 'PENDING' ? (
                        <p className="text-xs text-muted-foreground">
                          {t('reviewPendingHint')}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>

                {!isSuspended && (
                  <div className="space-y-3 border-t border-border pt-4">
                    <p className="text-sm font-medium text-foreground">
                      {t('finalDecisionLabel')}
                    </p>
                    <div className="space-y-2">
                      <FinalDecisionOption
                        label={t('finalDecisionVerify')}
                        description={t('finalDecisionVerifyDesc')}
                        checked={finalDecision === 'VERIFY'}
                        accent="accent-primary"
                        onChange={() => setFinalDecision('VERIFY')}
                      />
                      <FinalDecisionOption
                        label={t('finalDecisionReject')}
                        description={t('finalDecisionRejectDesc')}
                        checked={finalDecision === 'REJECT'}
                        accent="accent-destructive"
                        onChange={() => setFinalDecision('REJECT')}
                      />
                      <FinalDecisionOption
                        label={t('finalDecisionBlock')}
                        description={t('finalDecisionBlockDesc')}
                        checked={finalDecision === 'BLOCK'}
                        accent="accent-destructive"
                        onChange={() => setFinalDecision('BLOCK')}
                      />
                      <FinalDecisionOption
                        label={t('finalDecisionPending')}
                        description={t('finalDecisionPendingDesc')}
                        checked={finalDecision === 'PENDING'}
                        accent="accent-muted-foreground"
                        onChange={() => setFinalDecision('PENDING')}
                      />
                    </div>

                    {(finalDecision === 'REJECT' || finalDecision === 'BLOCK') && (
                      <FormTextarea
                        label={t('finalReasonLabel')}
                        placeholder={
                          finalDecision === 'BLOCK'
                            ? t('finalReasonRequiredPlaceholder')
                            : t('finalReasonOptionalPlaceholder')
                        }
                        value={finalReason}
                        onChange={(e) => {
                          setFinalReason(e.target.value);
                          setFinalError(null);
                        }}
                        rows={3}
                      />
                    )}
                    {finalError && (
                      <p className="text-sm text-destructive">{finalError}</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              activeDoc && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      {activeDoc.label}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {activeDoc.requirement === 'REQUIRED'
                        ? t('required')
                        : t('optional')}
                    </p>
                  </div>
                  {activeDoc.reviewStatus && (
                    <DocReviewBadge status={activeDoc.reviewStatus} t={t} />
                  )}
                </div>

                {activeDoc.rejectionReason && (
                  <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                    <AlertCircle
                      size={14}
                      className="text-destructive flex-shrink-0 mt-0.5"
                    />
                    <p className="text-xs text-destructive">
                      {activeDoc.rejectionReason}
                    </p>
                  </div>
                )}

                {activeDoc.documentNumber && (
                  <div>
                    <p className="text-sm text-muted-foreground">
                      {t('documentNumber')}
                    </p>
                    <p className="text-sm text-foreground font-medium mt-0.5">
                      {activeDoc.documentNumber}
                    </p>
                  </div>
                )}

                <UploadOnBehalf
                  orgId={orgId}
                  doc={{
                    id: activeDoc.id,
                    documentType: activeDoc.documentType,
                    label: activeDoc.label,
                    fileName: activeDoc.fileName,
                    fileSize: activeDoc.fileSize,
                    mimeType: activeDoc.mimeType,
                  }}
                  isUploading={uploadingDoc === activeDoc.documentType}
                  onUploadFile={handleFile}
                  t={t}
                />

                {!isSuspended && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-foreground">
                      {t('reviewDecisionLabel')}
                    </p>
                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                        <input
                          type="radio"
                          name={`review-${activeDoc.documentType}`}
                          value="PENDING"
                          checked={reviewAction === 'PENDING'}
                          onChange={() => setReviewAction('PENDING')}
                          className="h-4 w-4 accent-muted-foreground"
                        />
                        {t('reviewPending')}
                      </label>
                      <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                        <input
                          type="radio"
                          name={`review-${activeDoc.documentType}`}
                          value="APPROVE"
                          checked={reviewAction === 'APPROVE'}
                          onChange={() => setReviewAction('APPROVE')}
                          className="h-4 w-4 accent-primary"
                        />
                        {t('reviewApprove')}
                      </label>
                      <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                        <input
                          type="radio"
                          name={`review-${activeDoc.documentType}`}
                          value="REJECT"
                          checked={reviewAction === 'REJECT'}
                          onChange={() => setReviewAction('REJECT')}
                          className="h-4 w-4 accent-destructive"
                        />
                        {t('reviewReject')}
                      </label>
                    </div>
                  </div>
                )}

                {!isSuspended && reviewAction === 'REJECT' && (
                  <FormTextarea
                    label={t('rejectionMessageLabel')}
                    placeholder={t('rejectionMessagePlaceholder')}
                    value={rejectionMessage}
                    onChange={(e) => setRejectionMessage(e.target.value)}
                    rows={3}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 px-6 py-4 border-t border-border">
            <Button
              variant="outline"
              onClick={() => goToStep(Math.max(0, activeStep - 1))}
              disabled={activeStep === 0 || reviewing || isVerifying}
            >
              {t('backStep')}
            </Button>
            {isReviewStep ? (
              <Button
                className="flex-1"
                isLoading={isVerifying || isRequestingChanges || isSuspending}
                disabled={false}
                onClick={() => void (isSuspended ? onClose() : handleFinalize())}
              >
                {isSuspended
                  ? t('doneLabel')
                  : finalDecision === 'VERIFY'
                    ? t('verifyOrganization')
                    : finalDecision === 'REJECT'
                      ? t('rejectSubmit')
                      : finalDecision === 'BLOCK'
                        ? t('suspend')
                        : t('doneLabel')}
              </Button>
            ) : (
              <Button
                className="flex-1"
                isLoading={reviewing}
                disabled={false}
                onClick={handleNextAction}
              >
                {isSuspended
                  ? t('nextStep')
                  : reviewAction === 'REJECT'
                    ? t('rejectAndNext')
                    : reviewAction === 'APPROVE'
                      ? t('approveAndNext')
                      : t('nextStep')}
              </Button>
            )}
          </div>
        </>
      )}
    </AdminSheetShell>
  );
}

function FinalDecisionOption({
  label,
  description,
  checked,
  accent,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  accent: string;
  onChange: () => void;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
        checked
          ? 'border-primary bg-primary/5'
          : 'border-border hover:border-muted-foreground/40'
      }`}
    >
      <input
        type="radio"
        name="final-decision"
        checked={checked}
        onChange={onChange}
        className={`h-4 w-4 mt-0.5 ${accent}`}
      />
      <span className="space-y-0.5">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

function AdminSheetShell({
  isOpen,
  onClose,
  title,
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative ml-auto h-full w-full sm:w-[560px] bg-card shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={15} />
          </button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </div>
  );
}

function UploadOnBehalf({
  orgId,
  doc,
  isUploading,
  onUploadFile,
  t,
}: {
  orgId: string;
  doc: {
    id: string | null;
    documentType: VerificationDocumentType;
    label: string;
    fileName: string | null;
    fileSize: number | null;
    mimeType: string | null;
  };
  isUploading: boolean;
  onUploadFile: (documentType: VerificationDocumentType, file: File) => Promise<void>;
  t: ReturnType<typeof useTranslations<'adminVerificationDetail'>>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!doc.id || !isImageMime(doc.mimeType)) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    const load = async () => {
      try {
        const blob = await api.getBlob(getAdminVerificationDocumentUrl(orgId, doc.id!));
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewSrc(objectUrl);
      } catch {
        if (!cancelled) setPreviewSrc(null);
      }
    };
    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [orgId, doc.id, doc.mimeType]);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) void onUploadFile(doc.documentType, file);
  };

  const fileUrl = doc.id
    ? getAdminVerificationDocumentUrl(orgId, doc.id)
    : '';

  return (
    <div>
      <p className="text-sm font-medium text-foreground mb-3">{t('documentOnBehalf')}</p>

      {doc.fileName ? (
        <div className="rounded-card border border-border p-3 space-y-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => doc.id && setPreviewOpen(true)}
              className="flex items-center gap-3 flex-1 min-w-0 text-left group"
            >
              <div className="w-14 h-14 rounded-lg bg-muted flex items-center justify-center overflow-hidden flex-shrink-0 border border-border">
                {previewSrc && isImageMime(doc.mimeType) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewSrc}
                    alt={doc.fileName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FileTypeIcon fileName={doc.fileName ?? ''} mimeType={doc.mimeType} />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors">
                  {truncateFileName(doc.fileName, 28)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formatFileSize(doc.fileSize)} • {mimeToLabel(doc.mimeType)}
                </p>
              </div>
            </button>
          </div>
          <DropZone
            isUploading={isUploading}
            onClick={() => fileInputRef.current?.click()}
            onDrop={handleFiles}
            t={t}
          />
        </div>
      ) : (
        <DropZone
          isUploading={isUploading}
          onClick={() => fileInputRef.current?.click()}
          onDrop={handleFiles}
          t={t}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/*"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
        disabled={isUploading}
      />

      {previewOpen && doc.id && (
        <FilePreviewModal
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={doc.label}
          fileName={doc.fileName ?? ''}
          mimeType={doc.mimeType}
          fetchUrl={fileUrl}
        />
      )}
    </div>
  );
}

function DropZone({
  isUploading,
  onClick,
  onDrop,
  t,
}: {
  isUploading: boolean;
  onClick: () => void;
  onDrop: (files: FileList | null) => void;
  t: ReturnType<typeof useTranslations<'adminVerificationDetail'>>;
}) {
  return (
    <div
      onClick={onClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(e.dataTransfer.files);
      }}
      className="border-2 border-dashed border-border rounded-lg p-5 text-center cursor-pointer hover:border-primary transition-colors"
    >
      {isUploading ? (
        <Loader2 className="mx-auto mb-2 animate-spin text-muted-foreground" size={20} />
      ) : (
        <Upload className="mx-auto mb-2 text-muted-foreground" size={20} />
      )}
      <p className="text-sm text-foreground font-medium mb-0.5">{t('dropOrClick')}</p>
      <p className="text-xs text-muted-foreground">{t('supportedFormats')}</p>
    </div>
  );
}

function DocReviewBadge({
  status,
  t,
}: {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  t: ReturnType<typeof useTranslations<'adminVerificationDetail'>>;
}) {
  const map: Record<string, { label: string; cls: string }> = {
    APPROVED: {
      label: t('reviewAPPROVED'),
      cls: 'bg-success/10 text-success',
    },
    REJECTED: {
      label: t('reviewREJECTED'),
      cls: 'bg-destructive/10 text-destructive',
    },
    PENDING: {
      label: t('reviewPENDING'),
      cls: 'bg-warning/10 text-warning',
    },
  };
  const badge = map[status];
  if (!badge) return null;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}
    >
      {badge.label}
    </span>
  );
}

function mimeToLabel(mimeType: string | null): string {
  if (!mimeType) return '';
  if (mimeType === 'application/pdf') return 'PDF';
  const ext = mimeType.split('/')[1];
  return ext ? ext.toUpperCase() : mimeType;
}

function formatFileSize(bytes: number | null): string {
  if (bytes == null) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
