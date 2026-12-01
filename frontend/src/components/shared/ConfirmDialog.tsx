'use client';

import { useEffect } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { Button } from './Button';
import { useTranslations } from 'next-intl';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  isLoading?: boolean;
  hideCancel?: boolean;
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  isLoading = false,
  hideCancel = false,
}: ConfirmDialogProps) {
  const t = useTranslations('common');
  
  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = 'unset';
      };
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose, isLoading]);

  if (!isOpen) return null;

  const icons = {
    danger: AlertTriangle,
    warning: AlertTriangle,
    info: Info,
  };

  const colors = {
    danger: 'var(--color-destructive)',
    warning: 'var(--color-warning)',
    info: 'var(--color-info)',
  };

  const bgColors = {
    danger: 'var(--color-destructive-subtle)',
    warning: 'var(--color-warning-subtle)',
    info: 'var(--color-info-subtle)',
  };

  const Icon = icons[variant];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) {
          onClose();
        }
      }}
    >
      <div
        className="max-w-md w-full flex flex-col bg-card rounded-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Content */}
        <div className="px-6 py-6">
          <div className="flex items-start gap-4">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: bgColors[variant] }}
            >
              <Icon size={24} style={{ color: colors[variant] }} />
            </div>
            <div className="flex-1 space-y-2">
              <h3 className="text-xl font-semibold text-foreground">
                {title}
              </h3>
              <p
                className="text-sm text-muted-foreground leading-relaxed"
              >
                {message}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border">
          {!hideCancel && (
            <Button variant="outline" onClick={onClose} disabled={isLoading}>
              {cancelLabel ?? t('cancel')}
            </Button>
          )}
          <Button
            variant={variant === 'danger' ? 'destructive' : 'primary'}
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {confirmLabel ?? t('confirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}
