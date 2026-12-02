import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatNum } from '../../domain/i18n.ts';
import {
  DEFAULT_TABLE_PAGE_SIZE,
  paginateItems,
  type PaginationResult,
} from '../../domain/logic.ts';

export interface UsePaginationReturn<T> extends PaginationResult<T> {
  setPage: React.Dispatch<React.SetStateAction<number>>;
}

/**
 * Reusable table pagination hook (default 20 entries per page).
 * Automatically clamps the active page when the filtered dataset shrinks.
 */
export function usePagination<T>(
  items: T[],
  pageSize = DEFAULT_TABLE_PAGE_SIZE
): UsePaginationReturn<T> {
  const [page, setPage] = useState(1);

  const result = useMemo(
    () => paginateItems(items, page, pageSize),
    [items, page, pageSize]
  );

  useEffect(() => {
    if (page !== result.page) {
      setPage(result.page);
    }
  }, [page, result.page]);

  return {
    ...result,
    setPage,
  };
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export interface TablePaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
}

/**
 * Minimal hairline-bordered pagination bar.
 * Automatically hides itself whenever totalItems <= pageSize (default 20).
 */
export const TablePagination: React.FC<TablePaginationProps> = ({
  page,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  pageSize = DEFAULT_TABLE_PAGE_SIZE,
  onPageChange,
  className = '',
}) => {
  const { lang, latinDigits, tr } = useApp();

  if (totalItems <= pageSize) return null;

  const pageTokens = buildPageNumbers(page, totalPages);

  return (
    <div
      data-testid="table-pagination"
      className={`flex flex-wrap items-center justify-between gap-3 border-t border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/60 px-4 py-2.5 text-xs ${className}`}
    >
      <div className="text-[11.5px] text-[var(--m3-text-secondary)] tabular-nums">
        {tr(
          `Showing ${formatNum(startIndex, lang, latinDigits)}–${formatNum(endIndex, lang, latinDigits)} of ${formatNum(totalItems, lang, latinDigits)}`,
          `نمایش ${formatNum(startIndex, lang, latinDigits)} تا ${formatNum(endIndex, lang, latinDigits)} از ${formatNum(totalItems, lang, latinDigits)}`
        )}
      </div>

      <nav
        aria-label={tr('Table pagination', 'صفحه‌بندی جدول')}
        className="flex items-center gap-1"
      >
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          aria-label={tr('Previous page', 'صفحه قبلی')}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--m3-text)] transition hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)] disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          <span className="hidden sm:inline">{tr('Previous', 'قبلی')}</span>
        </button>

        {pageTokens.map((token, idx) =>
          token === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-[var(--m3-text-muted)] select-none"
            >
              …
            </span>
          ) : (
            <button
              key={token}
              type="button"
              onClick={() => onPageChange(token)}
              aria-current={token === page ? 'page' : undefined}
              aria-label={tr(`Page ${token}`, `صفحه ${formatNum(token, lang, latinDigits)}`)}
              className={`min-w-[30px] rounded-lg px-2 py-1 text-[11.5px] font-medium tabular-nums transition ${
                token === page
                  ? 'bg-[var(--m3-primary)] font-semibold text-white'
                  : 'border border-transparent text-[var(--m3-text-secondary)] hover:border-[var(--m3-outline-subtle)] hover:bg-[var(--m3-surface)] hover:text-[var(--m3-text)]'
              }`}
            >
              {formatNum(token, lang, latinDigits)}
            </button>
          )
        )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          aria-label={tr('Next page', 'صفحه بعدی')}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--m3-text)] transition hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)] disabled:pointer-events-none disabled:opacity-40"
        >
          <span className="hidden sm:inline">{tr('Next', 'بعدی')}</span>
          <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </button>
      </nav>
    </div>
  );
};
