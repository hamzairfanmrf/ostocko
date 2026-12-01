'use client';

import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';
import { useTranslations } from 'next-intl';

interface FormSheetProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  submitDisabled?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  showCancelButton?: boolean;
  width?: string;
  extraActions?: ReactNode;
  contentClassName?: string;
}

export function FormSheet({
  title,
  children,
  onClose,
  onSubmit,
  isSubmitting = false,
  submitDisabled = false,
  submitLabel,
  cancelLabel,
  showCancelButton = true,
  width = 'w-full max-w-[560px] sm:w-[560px]',
  extraActions,
  contentClassName,
}: FormSheetProps) {
  const t = useTranslations('common');

  // Prevent body scroll when sheet is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev || 'unset';
    };
  }, []);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose, isSubmitting]);

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isSubmitting) {
            onClose();
          }
        }}
      />
      <div
        className={`relative ml-auto h-[100dvh] ${width} bg-card shadow-2xl flex flex-col max-w-full`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
            aria-label={t('closeModal')}
          >
            <X size={15} />
          </button>
        </div>

        {/* Content */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="flex flex-col flex-1 overflow-hidden"
        >
          <fieldset disabled={isSubmitting} className="flex flex-col flex-1 min-h-0 min-w-0">
            <div className={`flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-gutter:stable] ${contentClassName ?? 'px-6 py-6 space-y-6 flex flex-col'}`}>
              {children}
            </div>
          </fieldset>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border shrink-0">
            {extraActions && <div className="flex items-center gap-2 mr-auto">{extraActions}</div>}
            {showCancelButton && (
              <Button
                variant="outline"
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="hidden sm:inline-flex"
              >
                {cancelLabel ?? t('cancel')}
              </Button>
            )}
            <Button
              type="submit"
              isLoading={isSubmitting}
              disabled={submitDisabled || isSubmitting}
              className="w-full sm:w-auto"
            >
              {submitLabel ?? t('save')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
