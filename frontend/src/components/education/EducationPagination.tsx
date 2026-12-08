import { useId, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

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

const navigationButtonClass = 'size-11 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold tabular-nums transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-50';
const inactiveButtonClass = 'border-slate-200 bg-white text-slate-600 shadow-sm shadow-slate-100/60 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700';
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
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 bg-slate-50/70 px-4 py-4 sm:px-5 xl:px-6">
      <div className="min-w-0 space-y-1 text-xs leading-5 text-slate-500">
        {(summary !== undefined || defaultSummary !== null) && <div aria-live="polite" aria-atomic="true">{summary !== undefined ? summary : defaultSummary}</div>}
        <p className="tabular-nums">Trang <span className="font-semibold text-slate-700">{formatCount(currentPage)}</span> / {formatCount(pages)}</p>
      </div>

      <div className="flex w-full min-w-0 flex-col items-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
        {pageSize !== undefined && pageSizeOptions?.length && onPageSizeChange ? (
          <label htmlFor={pageSizeId} className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
            <span>{pageSizeLabel}</span>
            <select
              id={pageSizeId}
              aria-label={pageSizeAriaLabel}
              value={pageSize}
              disabled={disabled}
              onChange={event => onPageSizeChange(Number(event.target.value))}
              className="min-h-11 min-w-20 rounded-xl border border-slate-200 bg-white px-3 text-base font-semibold text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-orange-400 focus:ring-4 focus:ring-orange-100/70 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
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
                className={`${navigationButtonClass} ${number === currentPage ? 'inline-flex border-orange-700 bg-orange-700 text-white shadow-sm shadow-orange-900/10' : `${inactiveButtonClass} hidden lg:inline-flex`}`}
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
