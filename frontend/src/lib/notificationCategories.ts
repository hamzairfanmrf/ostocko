import {
  Bell,
  Building2,
  CreditCard,
  FileCheck2,
  FileText,
  Package,
  ShieldCheck,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from 'lucide-react';

export const NOTIFICATION_CATEGORIES = [
  'RFQ',
  'QUOTATION',
  'CATALOG',
  'SUBSCRIPTION',
  'VERIFICATION',
  'ORGANIZATION',
  'PROCUREMENT',
  'SUPPLIER',
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Consistent neutral background behind every category icon badge. */
export const CATEGORY_BADGE_BG = 'var(--color-muted)';

interface CategoryStyle {
  icon: LucideIcon;
  color: string;
  subtle: string;
}

const STYLES: Record<NotificationCategory, CategoryStyle> = {
  RFQ: { icon: FileText, color: 'var(--color-info)', subtle: 'var(--color-info-subtle)' },
  QUOTATION: {
    icon: FileCheck2,
    color: 'var(--color-primary)',
    subtle: 'var(--color-primary-subtle)',
  },
  CATALOG: {
    icon: Package,
    color: 'var(--color-warning)',
    subtle: 'var(--color-warning-subtle)',
  },
  SUBSCRIPTION: {
    icon: CreditCard,
    color: 'var(--color-secondary-accent)',
    subtle: 'var(--color-secondary-accent-subtle)',
  },
  VERIFICATION: {
    icon: ShieldCheck,
    color: 'var(--color-success)',
    subtle: 'var(--color-success-subtle)',
  },
  ORGANIZATION: {
    icon: Building2,
    color: 'var(--color-muted-foreground)',
    subtle: 'var(--color-muted)',
  },
  PROCUREMENT: {
    icon: ShoppingCart,
    color: 'var(--color-info)',
    subtle: 'var(--color-info-subtle)',
  },
  SUPPLIER: {
    icon: Truck,
    color: 'var(--color-warning)',
    subtle: 'var(--color-warning-subtle)',
  },
};

const FALLBACK: CategoryStyle = {
  icon: Bell,
  color: 'var(--color-muted-foreground)',
  subtle: 'var(--color-muted)',
};

export function getCategoryStyle(
  category: string | null | undefined,
): CategoryStyle {
  return category && category in STYLES
    ? STYLES[category as NotificationCategory]
    : FALLBACK;
}
