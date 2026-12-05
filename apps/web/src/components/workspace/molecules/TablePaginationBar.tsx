'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export interface TablePaginationBarProps {
  totalItems: number;
  page: number;
  pageSize: number;
  pageSizeOptions?: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function TablePaginationBar({
  totalItems,
  page,
  pageSize,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  onPageChange,
  onPageSizeChange,
}: TablePaginationBarProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface-muted/50 px-3 py-2 text-[11px] text-ink-muted">
      <span>
        Mostrando <strong className="font-semibold text-ink-primary tabular-nums">{startIndex}–{endIndex}</strong> de{' '}
        <strong className="font-semibold text-ink-primary tabular-nums">{totalItems}</strong>
      </span>

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1.5">
          <span>Por página</span>
          <select
            aria-label="Ítems por página"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="cursor-pointer rounded-md border border-border-subtle bg-surface-panel px-1.5 py-0.5 text-[11px] font-medium text-ink-primary tabular-nums focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Página anterior"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-border-subtle bg-surface-panel text-ink-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="px-1.5 font-mono text-[11px] text-ink-primary tabular-nums">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            aria-label="Página siguiente"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-border-subtle bg-surface-panel text-ink-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
