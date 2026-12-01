'use client';

import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FieldErrorProps {
  message?: string;
  className?: string;
  id?: string;
}

export function FieldError({ message, className, id }: FieldErrorProps) {
  if (!message) return null;

  return (
    <p
      id={id}
      className={cn(
        'flex items-center gap-1 text-xs text-destructive',
        className,
      )}
    >
      <AlertCircle size={12} className="shrink-0" />
      {message}
    </p>
  );
}