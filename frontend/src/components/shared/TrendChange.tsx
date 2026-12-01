'use client';

import { TrendingUp, TrendingDown } from 'lucide-react';

interface TrendChangeProps {
  change?: string;
  className?: string;
  iconSize?: number;
}

export function TrendChange({ change, className = '', iconSize = 14 }: TrendChangeProps) {
  const down = change?.startsWith('↓');
  const up = change?.startsWith('↑');
  const text = change?.replace(/^[↑↓]\s*/, '');
  const Icon = down ? TrendingDown : up ? TrendingUp : null;
  const color = down
    ? 'text-destructive'
    : up
      ? 'text-success'
      : 'text-muted-foreground';

  return (
    <span className={`flex items-center gap-1 font-medium ${color} ${className}`}>
      {Icon && <Icon size={iconSize} />}
      <span className="truncate">{text || '—'}</span>
    </span>
  );
}
