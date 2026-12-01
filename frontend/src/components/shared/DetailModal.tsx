'use client';

import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface DetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function DetailModal({
  isOpen,
  onClose,
  title,
  children,
  actions,
  size = 'md',
}: DetailModalProps) {
  const t = useTranslations('common');
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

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
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${sizeClasses[size]} flex flex-col bg-card rounded-card shadow-lg max-h-[calc(100vh-2rem)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h3 className="text-xl font-semibold text-foreground">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md transition-colors text-muted-foreground"
            aria-label={t('close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-6 overflow-y-auto">{children}</div>

        {actions && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
