import { Button } from './Button';
import { FilterSelect } from './FilterSelect';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  disabled?: boolean;
  pageSizeOptions?: number[];
  isLocked?: boolean;
  onLockedPageClick?: () => void;
}

export function Pagination({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  disabled = false,
  pageSizeOptions = [10, 20, 50, 100],
  isLocked = false,
  onLockedPageClick,
}: PaginationProps) {
  const t = useTranslations('pagination');
  if (totalPages <= 1 && !onPageSizeChange) return null;

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 7; // Show max 7 page buttons

    if (totalPages <= maxVisible) {
      // Show all pages if total is small
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Always show first page
      pages.push(1);

      if (currentPage > 3) {
        pages.push('...');
      }

      // Show pages around current page
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (currentPage < totalPages - 2) {
        pages.push('...');
      }

      // Always show last page
      pages.push(totalPages);
    }

    return pages;
  };

  const pageNumbers = getPageNumbers();

  // Calculate range display
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems ?? 0);

  const handlePageClick = (targetPage: number) => {
    if (isLocked && targetPage > 1) {
      if (onLockedPageClick) {
        onLockedPageClick();
      }
      return;
    }
    onPageChange(targetPage);
  };

  return (
    <div className="flex flex-col gap-3 w-full text-sm mt-6 lg:flex-row lg:items-center lg:justify-between">
      {/* Page navigation - top on mobile, center on desktop */}
      <div className="flex items-center justify-center gap-1 md:gap-2 shrink-0 order-1 lg:order-2 max-w-full overflow-x-auto">
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage <= 1 || disabled}
          onClick={() => handlePageClick(currentPage - 1)}
          className="h-8 w-8 p-0 shrink-0"
          aria-label={t('previous')}
        >
          <ChevronLeft className="w-4 h-4 shrink-0" strokeWidth={2} />
        </Button>

        <div className="flex items-center gap-1 shrink-0">
          {pageNumbers.map((page, index) => {
            if (page === '...') {
              return (
                <span key={`ellipsis-${index}`} className="px-1 text-muted-foreground">
                  ...
                </span>
              );
            }
            const isActive = page === currentPage;
            return (
              <button
                key={page}
                onClick={() => handlePageClick(page as number)}
                disabled={disabled}
                className={`min-w-[32px] h-8 px-2 text-sm rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  isActive
                    ? 'font-semibold text-primary-foreground bg-primary border-0'
                    : 'font-normal text-foreground bg-transparent border border-border hover:bg-accent'
                }`}
              >
                {page}
              </button>
            );
          })}
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={currentPage >= totalPages || disabled}
          onClick={() => handlePageClick(currentPage + 1)}
          className="h-8 w-8 p-0 shrink-0"
          aria-label={t('next')}
        >
          <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={2} />
        </Button>
      </div>

      {/* Bottom row on mobile: showing text left, per-page right | desktop: left & right of row */}
      <div className="flex items-center justify-between w-full gap-4 order-2 lg:contents">
        {/* Left side */}
        <div className="text-muted-foreground shrink truncate text-xs sm:text-sm lg:order-1">
          {totalItems !== undefined && t('showingResults', { startItem, endItem, totalItems })}
        </div>

        {/* Right side - dropdown only, per page text removed */}
        {onPageSizeChange && (
          <div className="flex flex-row items-center justify-center shrink-0 lg:order-3">
            <FilterSelect
              className="w-[64px] h-8 text-xs"
              value={String(pageSize)}
              onChange={(v) => onPageSizeChange(Number(v))}
              disabled={disabled}
              options={pageSizeOptions.map((s) => ({ value: String(s), label: String(s) }))}
            />
          </div>
        )}
      </div>
    </div>
  );
}
