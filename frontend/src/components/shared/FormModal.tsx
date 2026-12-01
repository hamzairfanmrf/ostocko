'use client';

import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';
import { useTranslations } from 'next-intl';

interface FormModalProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  submitDisabled?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  extraActions?: ReactNode;
}

export function FormModal({
  title,
  children,
  onClose,
  onSubmit,
  isSubmitting = false,
  submitDisabled = false,
  submitLabel,
  cancelLabel,
  size = 'md',
  extraActions,
}: FormModalProps) {
  const t = useTranslations('common');
  
  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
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

  const sizeClasses = {
    sm: 'max-w-lg',
    md: 'max-w-2xl',
    lg: 'max-w-4xl',
    xl: 'max-w-6xl',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        className={`w-full ${sizeClasses[size]} flex flex-col bg-card rounded-card shadow-lg max-h-[calc(100vh-2rem)]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4 border-b border-border"
        >
          <h3
            className="text-xl font-semibold text-foreground"
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-md transition-colors text-muted-foreground"
            aria-label={t('closeModal')}
          >
            <X size={20} />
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
          <fieldset disabled={isSubmitting} className="contents">
            <div className="px-6 py-6 space-y-6 overflow-y-auto">
              {children}
            </div>
          </fieldset>

          {/* Footer */}
          <div
            className="flex items-center justify-between gap-3 px-6 py-4 border-t border-border"
          >
            <div className="flex items-center gap-2">
              {extraActions}
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
              >
                {cancelLabel ?? t('cancel')}
              </Button>
              <Button type="submit" isLoading={isSubmitting} disabled={submitDisabled || isSubmitting}>
                {submitLabel ?? t('save')}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
