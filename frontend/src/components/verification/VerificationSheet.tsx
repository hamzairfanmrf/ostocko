'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { Stepper } from '@/components/shared/Stepper';
import { InlineNotice } from '@/components/shared/InlineNotice';
import {
  useUploadVerificationDocument,
  useRemoveVerificationDocument,
  useSubmitVerification,
  getVerificationDocumentUrl,
} from '@/hooks';
import { toast } from '@/lib/toast';
import type {
  VerificationDocument,
  VerificationStatusResponse,
} from '@/types/verification';
import { documentNumberSchema } from '@/schemas/verification';
import { api } from '@/lib/api';
import {
  FilePreviewModal,
  truncateFileName,
} from '@/components/shared/FilePreviewModal';
import { FileTypeIcon, isImageMime } from '@/components/shared/FileTypeIcon';

interface VerificationSheetProps {
  isOpen: boolean;
  onClose: () => void;
  status: VerificationStatusResponse | undefined;
}

export function VerificationSheet({
  isOpen,
  onClose,
  status,
}: VerificationSheetProps) {
  const t = useTranslations('verification');

  const uploadMutation = useUploadVerificationDocument();
  const removeMutation = useRemoveVerificationDocument();
  const submitMutation = useSubmitVerification();

  const docSteps = useMemo(() => status?.documents ?? [], [status]);

  const isRequiredDoc = (d: VerificationDocument) =>
    d.enabled && d.requirement === 'REQUIRED';
  const steps = useMemo(
    () => [
      ...docSteps.map((d) => ({
        key: d.documentType,
        label: d.label,
        doc: d,
      })),
      {
        key: 'verify',
        label: t('reviewStepTitle'),
        doc: undefined as VerificationDocument | undefined,
      },
    ],
    [docSteps, t],
  );

  const [activeStep, setActiveStep] = useState(0);
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [numberErrors, setNumberErrors] = useState<Record<string, string>>({});
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const initializedRef = useRef(false);

  const validateNumber = (docType: string, value: string): string | null => {
    const result = documentNumberSchema.safeParse(value);
    if (!result.success) {
      return result.error.issues[0]?.message ?? null;
    }
    return null;
  };

  const setNumberError = (docType: string, error: string | null) => {
    setNumberErrors((prev) => {
      if (error == null && !prev[docType]) return prev;
      const next = { ...prev };
      if (error == null) delete next[docType];
      else next[docType] = error;
      return next;
    });
  };

  const readOnly = status?.status === 'UNDER_REVIEW';
  const editable =
    status?.status === 'PENDING_VERIFICATION' ||
    status?.status === 'ACTION_REQUIRED' ||
    status?.status === 'VERIFIED';

  useEffect(() => {
    if (isOpen) {
      if (!status) return;
      if (!initializedRef.current) {
        initializedRef.current = true;
        const init: Record<string, string> = {};
        for (const d of status.documents) {
          if (d.documentNumber) init[d.documentType] = d.documentNumber;
        }
        setNumbers(init);
        const firstIncomplete = status.documents.findIndex(
          (d) => d.enabled && d.requirement === 'REQUIRED' && !d.numberProvided,
        );
        setActiveStep(
          status.status === 'VERIFIED' || status.status === 'UNDER_REVIEW'
            ? 0
            : firstIncomplete === -1
              ? steps.length - 1
              : firstIncomplete,
        );
      }
    } else {
      initializedRef.current = false;
    }
  }, [isOpen, status, steps.length]);

  if (!isOpen) return null;

  const firstIncomplete = docSteps.findIndex(
    (d) => d.enabled && d.requirement === 'REQUIRED' && !d.numberProvided,
  );
  const isVerified = status?.status === 'VERIFIED';
  const useActiveStep = isVerified || readOnly;
  const currentStep = useActiveStep
    ? activeStep
    : firstIncomplete === -1
      ? steps.length - 1
      : firstIncomplete;
  const activeDoc = activeStep < docSteps.length ? docSteps[activeStep] : undefined;

  const canGoTo = (i: number) =>
    i <= (firstIncomplete === -1 ? steps.length - 1 : firstIncomplete);

  const handleGo = (i: number) => {
    if (!editable && !readOnly) return;
    if (canGoTo(i)) setActiveStep(i);
  };

  const handleFile = async (doc: VerificationDocument, file: File) => {
    const number = (numbers[doc.documentType] ?? '').trim();
    setUploadingDoc(doc.documentType);
    try {
      await uploadMutation.mutateAsync({
        documentType: doc.documentType,
        documentNumber: number || undefined,
        file,
      });
      toast.success(t('documentUploaded'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('uploadError'));
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleRemove = async (doc: VerificationDocument) => {
    if (!doc.id) return;
    try {
      await removeMutation.mutateAsync(doc.id);
      setNumbers((prev) => ({ ...prev, [doc.documentType]: '' }));
      toast.success(t('documentRemoved'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('removeError'));
    }
  };

  const handleSaveAndContinue = async () => {
    if (!activeDoc) return;
    const isRequired = isRequiredDoc(activeDoc);
    const number = (numbers[activeDoc.documentType] ?? '').trim();

    if (isRequired) {
      const error = validateNumber(activeDoc.documentType, number);
      if (error) {
        setNumberError(activeDoc.documentType, error);
        return;
      }
    }
    setNumberError(activeDoc.documentType, null);

    if (!number) {
      setActiveStep((s) => Math.min(s + 1, steps.length - 1));
      return;
    }

    setSaving(true);
    try {
      await uploadMutation.mutateAsync({
        documentType: activeDoc.documentType,
        documentNumber: number,
      });
      setActiveStep((s) => Math.min(s + 1, steps.length - 1));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('uploadError'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    try {
      await submitMutation.mutateAsync();
      onClose();
      toast.success(t('submittedMessage'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('submitError'));
    }
  };

  const locked = status?.status === 'SUSPENDED';

  const verifyEditable =
    status?.status === 'PENDING_VERIFICATION' ||
    status?.status === 'ACTION_REQUIRED';
  const canSubmit =
    verifyEditable &&
    !!status?.profileComplete &&
    (status?.missingRequirements ?? []).length === 0;

  return (
    <SheetShell isOpen={isOpen} onClose={onClose} title={t('title')}>
      {!status ? (
        <div className="px-6 py-6 overflow-y-auto">
          <p className="text-sm text-muted-foreground">{t('loadingError')}</p>
        </div>
      ) : locked ? (
        <div className="px-6 py-6 overflow-y-auto space-y-5">
          <div className="flex items-start gap-3 rounded-card border border-destructive/30 bg-destructive/5 p-4">
            <AlertCircle size={20} className="text-destructive flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">
                {t('marketplaceAccessLocked')}
              </p>
              <p className="text-sm text-muted-foreground mt-0.5">
                {t('marketplaceAccessLockedMessage')}
              </p>
            </div>
          </div>
          <Button fullWidth onClick={onClose}>{t('doneOk')}</Button>
        </div>
      ) : editable || readOnly ? (
        <div className="flex h-full min-h-0 flex-col">
          {/* Stepper */}
          <Stepper
            steps={steps.map((s) => ({ key: s.key, label: s.label }))}
            current={currentStep}
            onStepClick={handleGo}
            canGoTo={canGoTo}
          />

          {/* Re-verification notice for verified orgs */}
          {isVerified && (
            <InlineNotice
              variant="success"
              title={t('verifiedEditTitle')}
              message={t('verifiedEditMessage')}
            />
          )}

          {/* Under-review notice */}
          {readOnly && (
            <InlineNotice
              variant="info"
              title={t('underReviewTitle')}
              message={t('underReviewMessage')}
            />
          )}

          {/* Panel */}
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
            {activeDoc ? (
              <DocStepPanel
                doc={activeDoc}
                number={numbers[activeDoc.documentType] ?? ''}
                error={numberErrors[activeDoc.documentType]}
                onNumberChange={(v) => {
                  setNumbers((prev) => ({ ...prev, [activeDoc.documentType]: v }));
                  if (numberErrors[activeDoc.documentType]) {
                    setNumberError(activeDoc.documentType, null);
                  }
                }}
                isUploading={uploadingDoc === activeDoc.documentType}
                onUploadFile={handleFile}
                onRemove={handleRemove}
                isRemoving={removeMutation.isPending}
                readOnly={readOnly}
                t={t}
              />
            ) : (
              <VerifyPanel
                status={status}
                docSteps={docSteps}
                t={t}
              />
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center gap-3 px-6 py-4 border-t border-border">
            <Button
              variant="outline"
              onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
              disabled={activeStep === 0}
            >
              {t('backStep')}
            </Button>
            {activeDoc ? (
              readOnly ? (
                <Button
                  className="flex-1"
                  onClick={() =>
                    setActiveStep((s) => Math.min(s + 1, steps.length - 1))
                  }
                >
                  {t('next')}
                </Button>
              ) : (
                <Button
                  className="flex-1"
                  isLoading={saving}
                  onClick={handleSaveAndContinue}
                >
                  {t('next')}
                </Button>
              )
            ) : readOnly || isVerified ? (
              <Button className="flex-1" onClick={onClose}>
                {t('done')}
              </Button>
            ) : (
              <Button
                className="flex-1"
                size="lg"
                isLoading={submitMutation.isPending}
                onClick={handleSubmit}
                disabled={!canSubmit}
              >
                {t('submitForVerification')}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="px-6 py-6 overflow-y-auto">
          <p className="text-sm text-muted-foreground">{t('loadingError')}</p>
        </div>
      )}
    </SheetShell>
  );
}

function SheetShell({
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

function DocStepPanel({
  doc,
  number,
  error,
  onNumberChange,
  isUploading,
  onUploadFile,
  onRemove,
  isRemoving,
  readOnly,
  t,
}: {
  doc: VerificationDocument;
  number: string;
  error?: string;
  onNumberChange: (value: string) => void;
  isUploading: boolean;
  onUploadFile: (doc: VerificationDocument, file: File) => Promise<void>;
  onRemove: (doc: VerificationDocument) => Promise<void>;
  isRemoving: boolean;
  readOnly: boolean;
  t: ReturnType<typeof useTranslations<'verification'>>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewSrc = useDocumentPreviewSrc(doc);
  const [previewOpen, setPreviewOpen] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onUploadFile(doc, file);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <FormInput
        label={t('numberFieldLabel', { label: doc.label })}
        placeholder={t('numberPlaceholder')}
        value={number}
        error={error}
        onChange={(e) => onNumberChange(e.target.value)}
        required
        disabled={readOnly}
      />

      <div>
        <p className="text-sm font-medium text-foreground">
          {t('documentOptionalLabel')}
        </p>
        <p className="text-xs text-muted-foreground mb-3">
          {t('documentMatchHint')}
        </p>

        {doc.uploaded && doc.fileName ? (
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
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onRemove(doc)}
                  disabled={isRemoving}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-btn text-muted-foreground hover:text-destructive hover:bg-muted transition-colors disabled:opacity-50 flex-shrink-0"
                  aria-label={t('removeDocument')}
                  title={t('removeDocument')}
                >
                  {isRemoving ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Trash2 size={16} />
                  )}
                </button>
              )}
            </div>
            <div
              onClick={readOnly ? undefined : () => fileInputRef.current?.click()}
              onDragOver={
                readOnly ? undefined : (e) => e.preventDefault()
              }
              onDrop={
                readOnly
                  ? undefined
                  : (e) => {
                      e.preventDefault();
                      handleFiles(e.dataTransfer.files);
                    }
              }
              className={`border-2 border-dashed border-border rounded-lg p-5 text-center transition-colors ${
                readOnly
                  ? 'opacity-60 cursor-not-allowed'
                  : 'cursor-pointer hover:border-primary'
              }`}
            >
              {isUploading ? (
                <Loader2 className="mx-auto mb-2 animate-spin text-muted-foreground" size={20} />
              ) : (
                <Upload className="mx-auto mb-2 text-muted-foreground" size={20} />
              )}
              <p className="text-sm text-foreground font-medium mb-0.5">
                {t('dropOrClick')}
              </p>
              <p className="text-xs text-muted-foreground">{t('supportedFormats')}</p>
            </div>
          </div>
        ) : (
          <div
            onClick={readOnly ? undefined : () => fileInputRef.current?.click()}
            onDragOver={
              readOnly ? undefined : (e) => e.preventDefault()
            }
            onDrop={
              readOnly
                ? undefined
                : (e) => {
                    e.preventDefault();
                    handleFiles(e.dataTransfer.files);
                  }
            }
            className={`border-2 border-dashed border-border rounded-lg p-5 text-center transition-colors ${
              readOnly
                ? 'opacity-60 cursor-not-allowed'
                : 'cursor-pointer hover:border-primary'
            }`}
          >
            {isUploading ? (
              <Loader2 className="mx-auto mb-2 animate-spin text-muted-foreground" size={20} />
            ) : (
              <Upload className="mx-auto mb-2 text-muted-foreground" size={20} />
            )}
            <p className="text-sm text-foreground font-medium mb-0.5">
              {t('dropOrClick')}
            </p>
            <p className="text-xs text-muted-foreground">{t('supportedFormats')}</p>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,image/*"
          className="hidden"
          onChange={handleChange}
          disabled={readOnly || isUploading}
        />
      </div>

      {previewOpen && doc.id && (
        <FilePreviewModal
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={doc.label}
          fileName={doc.fileName ?? ''}
          mimeType={doc.mimeType}
          fetchUrl={getVerificationDocumentUrl(doc.id)}
        />
      )}
    </div>
  );
}

function VerifyPanel({
  status,
  docSteps,
  t,
}: {
  status: VerificationStatusResponse;
  docSteps: VerificationDocument[];
  t: ReturnType<typeof useTranslations<'verification'>>;
}) {
  const missingProfile = status.missingProfileFields ?? [];
  const missing = status.missingRequirements ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-foreground mb-1">
          {t('reviewStepTitle')}
        </h3>
        <p className="text-sm text-muted-foreground">{t('verifyStepDescription')}</p>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-card border border-border p-3">
        <p className="text-sm font-medium text-foreground">{t('stepProfile')}</p>
        {status.profileComplete ? (
          <span className="text-xs font-medium text-success">
            {t('complete')}
          </span>
        ) : (
          <span className="text-xs font-medium text-warning">
            {t('incomplete')}
          </span>
        )}
      </div>

      {!status.profileComplete && missingProfile.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {t('missingFields')} {missingProfile.join(', ')}
        </p>
      )}

      <div className="space-y-2">
        {docSteps.map((d) => (
          <DocReviewCard key={d.documentType} doc={d} t={t} />
        ))}
      </div>

      {missing.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t('cannotSubmit')} {missing.map((m) => m.label).join(', ')}
        </p>
      )}
    </div>
  );
}

function DocReviewCard({
  doc,
  t,
}: {
  doc: VerificationDocument;
  t: ReturnType<typeof useTranslations<'verification'>>;
}) {
  const previewSrc = useDocumentPreviewSrc(doc);
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <div className="rounded-card border border-border p-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => doc.id && setPreviewOpen(true)}
          disabled={!doc.id}
          className="flex items-center gap-3 flex-1 min-w-0 text-left group"
        >
          <div className="w-14 h-14 rounded-lg bg-muted flex items-center justify-center overflow-hidden flex-shrink-0 border border-border">
            {previewSrc && isImageMime(doc.mimeType) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewSrc}
                alt={doc.fileName ?? doc.label}
                className="w-full h-full object-cover"
              />
            ) : (
              <FileTypeIcon fileName={doc.fileName ?? ''} mimeType={doc.mimeType} />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">
              {doc.label}
            </p>
            {doc.documentNumber && (
              <p className="text-xs text-muted-foreground truncate mt-0.5">
                {doc.documentNumber}
              </p>
            )}
            {doc.uploaded && doc.fileName && (
              <p className="text-xs text-muted-foreground truncate">
                {truncateFileName(doc.fileName, 28)}
              </p>
            )}
          </div>
        </button>
        <div className="flex-shrink-0">
          {doc.reviewStatus ? (
            <ReviewBadge status={doc.reviewStatus} t={t} />
          ) : doc.numberProvided ? (
            <span className="text-xs font-medium text-success">
              {t('present')}
            </span>
          ) : doc.enabled && doc.requirement === 'REQUIRED' ? (
            <span className="text-xs font-medium text-warning">
              {t('missing')}
            </span>
          ) : (
            <span className="text-xs font-medium text-muted-foreground">
              {t('optional')}
            </span>
          )}
        </div>
      </div>
      {previewOpen && doc.id && (
        <FilePreviewModal
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={doc.label}
          fileName={doc.fileName ?? ''}
          mimeType={doc.mimeType}
          fetchUrl={getVerificationDocumentUrl(doc.id)}
        />
      )}
    </div>
  );
}

/**
 * Loads a protected verification document file through the authenticated API
 * and exposes it as a local object URL (the raw endpoint requires the auth
 * cookie, so a plain <img src> cannot load it cross-origin).
 */
function useDocumentPreviewSrc(doc: VerificationDocument): string | null {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    const load = async () => {
      if (!doc.id || !isImageMime(doc.mimeType)) return;
      try {
        const blob = await api.getBlob(getVerificationDocumentUrl(doc.id));
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      } catch {
        if (!cancelled) setSrc(null);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.id, doc.mimeType]);

  return src;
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

function ReviewBadge({
  status,
  t,
}: {
  status: VerificationDocument['reviewStatus'];
  t: ReturnType<typeof useTranslations<'verification'>>;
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
  const badge = status ? map[status] : null;
  if (!badge) return null;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}
    >
      {badge.label}
    </span>
  );
}
