'use client';

import { useRouter } from '@/i18n/routing';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title?: React.ReactNode;
  description?: string;
  breadcrumb?: BreadcrumbItem[];
  actions?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
}

export function PageHeader({
  title,
  description,
  actions,
  backHref,
  backLabel,
}: PageHeaderProps) {
  const t = useTranslations('common');
  const router = useRouter();

  const hasTitle = !!(title || description);

  return (
    <div className={`flex flex-col ${hasTitle ? 'mb-6 gap-3' : 'mb-4'}`}>
      {/* Back button row — also holds actions when there's no title */}
      {(backHref || (!hasTitle && actions)) && (
        <div className="hidden sm:flex items-center justify-between gap-3">
          {backHref && (
            <button
              onClick={() => router.back()}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors group"
            >
              <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
              <span>{backLabel || t('back')}</span>
            </button>
          )}
          {!hasTitle && actions && (
            <div className="flex items-center gap-2 flex-wrap sm:flex-shrink-0 sm:ms-auto">
              {actions}
            </div>
          )}
        </div>
      )}

      {/* Title + actions row — only when there's an actual title */}
      {hasTitle && (
        <div className="flex items-center justify-between gap-3 sm:gap-4 w-full">
          <div className="max-w-[70%] sm:max-w-none flex flex-col justify-center">
            {title && (
              <h1 className="text-display m-0 text-lg sm:text-xl md:text-2xl font-bold tracking-tight text-foreground leading-tight">
                {title}
              </h1>
            )}
            {description && (
              <p className="hidden sm:block text-sm text-muted-foreground leading-snug mt-0.5 line-clamp-2 sm:line-clamp-none">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2 flex-wrap sm:flex-shrink-0 sm:ms-auto pt-0.5">{actions}</div>}
        </div>
      )}
    </div>
  );
}



