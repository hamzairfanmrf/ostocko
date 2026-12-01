'use client';

import { useTranslations } from 'next-intl';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  color?: 'primary' | 'muted';
  className?: string;
}

const sizeMap = { sm: 16, md: 24, lg: 32 };

export function LoadingSpinner({ size = 'md', color = 'primary', className = '' }: LoadingSpinnerProps) {
  const t = useTranslations('common');
  const px = sizeMap[size];
  const trackColor = 'var(--color-muted)';
  const arcColor = color === 'primary' ? 'var(--color-primary)' : 'var(--color-muted-foreground)';

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      className={`animate-spin ${className}`}
      style={{ animationDuration: '600ms', animationTimingFunction: 'linear' }}
      aria-label={t('loadingAria')}
    >
      <circle cx="12" cy="12" r="10" stroke={trackColor} strokeWidth="3" />
      <path
        d="M12 2a10 10 0 0 1 10 10"
        stroke={arcColor}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
