import { useId, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { educationInputClass } from '@/utils/education/educationWorkspaceUi';

export interface EducationPaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  total?: number;
  pageSize?: number;
  itemLabel?: string;
  summary?: ReactNode;
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeLabel?: string;
  pageSizeAriaLabel?: string;
  ariaLabel?: string;
}

const navigationButtonClass = 'size-11 shrink-0 items-center justify-center rounded-lg text-sm font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const inactiveButtonClass = 'education-secondary-button';
const formatCount = (value: number) => value.toLocaleString('vi-VN');

export function EducationPagination({
  page,
  totalPages,
  onPageChange,
  disabled = false,
  total,
  pageSize,
  itemLabel = 'bản ghi',
  summary,
  pageSizeOptions,
  onPageSizeChange,
  pageSizeLabel = 'Mỗi trang',
  pageSizeAriaLabel,
  ariaLabel = 'Phân trang dữ liệu',
}: EducationPaginationProps) {
  const pageSizeId = useId();
  const pages = Math.max(1, Math.trunc(totalPages) || 1);
  const currentPage = Math.min(pages, Math.max(1, Math.trunc(page) || 1));
  const count = total === undefined ? undefined : Math.max(0, total);
  const rangeStart = count && pageSize ? Math.min((currentPage - 1) * pageSize + 1, count) : 0;
  const rangeEnd = count && pageSize ? Math.min(currentPage * pageSize, count) : 0;
  const numberedPages = pages <= 5
    ? Array.from({ length: pages }, (_, index) => index + 1)
    : currentPage <= 3
      ? [1, 2, 3, 4, pages]
      : currentPage >= pages - 2
        ? [1, pages - 3, pages - 2, pages - 1, pages]
        : [1, currentPage - 1, currentPage, currentPage + 1, pages];
  const defaultSummary = count === undefined ? null : pageSize
    ? `Hiển thị ${formatCount(rangeStart)}–${formatCount(rangeEnd)} / ${formatCount(count)} ${itemLabel}`
    : `Tổng ${formatCount(count)} ${itemLabel}`;
  const changePage = (nextPage: number) => {
    if (!disabled && nextPage >= 1 && nextPage <= pages && nextPage !== currentPage) onPageChange(nextPage);
  };

  return (
    <div className="education-pagination flex min-w-0 flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
      <div className="min-w-0 space-y-1 text-xs leading-5 text-[var(--ojt-muted)]">
        {(summary !== undefined || defaultSummary !== null) && <div aria-live="polite" aria-atomic="true">{summary !== undefined ? summary : defaultSummary}</div>}
        <p className="tabular-nums">Trang <span className="font-semibold text-slate-700">{formatCount(currentPage)}</span> / {formatCount(pages)}</p>
      </div>

      <div className="flex w-full min-w-0 flex-col items-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
        {pageSize !== undefined && pageSizeOptions?.length && onPageSizeChange ? (
          <label htmlFor={pageSizeId} className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 text-xs text-[var(--ojt-muted)]">
            <span>{pageSizeLabel}</span>
            <select
              id={pageSizeId}
              aria-label={pageSizeAriaLabel}
              value={pageSize}
              disabled={disabled}
              onChange={event => onPageSizeChange(Number(event.target.value))}
              className={`${educationInputClass} !w-auto min-w-20 font-semibold`}
            >
              {pageSizeOptions.map(size => <option key={size} value={size}>{formatCount(size)}</option>)}
            </select>
          </label>
        ) : null}

        <nav aria-label={ariaLabel} className="flex max-w-full flex-wrap items-center justify-center gap-1">
          <button type="button" aria-label="Trang trước" disabled={disabled || currentPage <= 1} onClick={() => changePage(currentPage - 1)} className={`${navigationButtonClass} ${inactiveButtonClass} inline-flex`}>
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          {numberedPages.map((number, index) => (
            <span key={number} className="contents">
              {index > 0 && number - numberedPages[index - 1] > 1 && <span aria-hidden="true" className="hidden h-11 w-5 items-center justify-center text-xs text-slate-400 lg:inline-flex">…</span>}
              <button
                type="button"
                aria-label={`Trang ${number}`}
                aria-current={number === currentPage ? 'page' : undefined}
                disabled={disabled}
                onClick={() => changePage(number)}
                className={`${navigationButtonClass} ${number === currentPage ? 'education-primary-button inline-flex' : `${inactiveButtonClass} hidden lg:inline-flex`}`}
              >
                {formatCount(number)}
              </button>
            </span>
          ))}
          <button type="button" aria-label="Trang sau" disabled={disabled || currentPage >= pages} onClick={() => changePage(currentPage + 1)} className={`${navigationButtonClass} ${inactiveButtonClass} inline-flex`}>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </nav>
      </div>
    </div>
  );
}
