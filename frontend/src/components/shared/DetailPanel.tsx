'use client';

import { X } from 'lucide-react';

interface DetailPanelProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}

export function DetailPanel({ isOpen, onClose, title, children, actions }: DetailPanelProps) {
  if (!isOpen) return null;

  return (
    <div className="bg-card rounded-card p-6 mb-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-foreground">
          {title}
        </h3>
        <button
          onClick={onClose}
          className="p-1.5 rounded-md transition-colors hover:bg-muted text-muted-foreground"
        >
          <X size={20} />
        </button>
      </div>
      {children}
      {actions && <div className="flex gap-3 pt-2 border-t border-t-border">{actions}</div>}
    </div>
  );
}

interface DetailFieldProps {
  label: string;
  value: React.ReactNode;
}

export function DetailField({ label, value }: DetailFieldProps) {
  return (
    <div>
      <span className="text-xs text-muted-foreground block mb-1">
        {label}
      </span>
      <div className="text-sm text-foreground">
        {value || '-'}
      </div>
    </div>
  );
}
