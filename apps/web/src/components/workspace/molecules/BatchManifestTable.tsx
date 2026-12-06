'use client';

import { useMemo, useState, type KeyboardEvent } from 'react';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import type { A2UIBatchItem } from '@tariffos/shared-types';
import { formatCurrencyAmount } from '@/lib/workspace/format-locale';
import { CopyHsButton } from '../atoms/CopyHsButton';
import { ConfidenceBadge } from '../atoms/ConfidenceBadge';
import { StatusPill } from '../atoms/StatusPill';
import { TablePaginationBar } from './TablePaginationBar';

const DEFAULT_PAGE_SIZE = 10;
const VIRTUALIZE_ROW_THRESHOLD = 50;

function getMissingCount(item: A2UIBatchItem): number {
  if ((item.clarifyingQuestions?.length ?? 0) > 0) return item.clarifyingQuestions!.length;
  return item.unresolved?.length ?? 0;
}

export function BatchManifestTable({
  items,
  selectedLine,
  onSelectLine,
  onOpenDossier,
}: {
  items: readonly A2UIBatchItem[];
  selectedLine: number | null;
  onSelectLine: (lineNumber: number) => void;
  onOpenDossier?: (lineNumber: number) => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [trackedSelectedLine, setTrackedSelectedLine] = useState<number | null>(selectedLine);

  if (selectedLine !== trackedSelectedLine) {
    setTrackedSelectedLine(selectedLine);
    if (selectedLine !== null) {
      const idx = items.findIndex((item) => item.lineNumber === selectedLine);
      if (idx >= 0) setPage(Math.floor(idx / pageSize) + 1);
    }
  }

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const hasAnyFob = items.some((item) => item.fobValue > 0);
  const rowContentVisibility =
    pagedItems.length > VIRTUALIZE_ROW_THRESHOLD
      ? '[content-visibility:auto] [contain-intrinsic-size:auto_48px]'
      : '';

  const handleRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, lineNumber: number, index: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      onSelectLine(lineNumber);
      return;
    }
    if (e.key === 'ArrowDown' && index < pagedItems.length - 1) {
      e.preventDefault();
      const next = pagedItems[index + 1];
      if (next) onSelectLine(next.lineNumber);
      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
      return;
    }
    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      const prev = pagedItems[index - 1];
      if (prev) onSelectLine(prev.lineNumber);
      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface-panel shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border-subtle bg-surface-muted text-xs font-medium text-ink-muted">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Mercancía / SKU</th>
              <th className="px-3 py-2">Partida SA</th>
              <th className="px-3 py-2">Confianza</th>
              <th className="px-3 py-2">AV</th>
              {hasAnyFob ? <th className="px-3 py-2">FOB</th> : null}
              <th className="px-3 py-2">Estado</th>
              {onOpenDossier ? <th className="px-2 py-2 text-right" aria-label="Detalle" /> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-hairline">
            {pagedItems.map((item, index) => {
              const isSelected = selectedLine === item.lineNumber;
              const missingCount = getMissingCount(item);
              const hasAlert = Boolean(
                item.flags?.some((f) => f.type === 'warn'),
              );
              return (
                <tr
                  key={item.lineNumber}
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => onSelectLine(item.lineNumber)}
                  onKeyDown={(e) => handleRowKeyDown(e, item.lineNumber, index)}
                  className={`cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none focus-visible:ring-inset ${rowContentVisibility} ${
                    isSelected ? 'bg-accent-soft' : 'hover:bg-surface-hover'
                  }`}
                >
                  <td className="px-3 py-2 font-mono text-ink-muted tabular-nums">{item.lineNumber}</td>
                  <td className="max-w-64 px-3 py-2">
                    <div className="truncate font-medium text-ink-primary">{item.description}</div>
                    {item.skuOrRef ? (
                      <div className="font-mono text-[10px] text-ink-muted">{item.skuOrRef}</div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    <CopyHsButton hsCode={item.hsCode} size="sm" />
                  </td>
                  <td className="px-3 py-2">
                    {item.confidenceLevel || typeof item.confidencePct === 'number' ? (
                      <ConfidenceBadge label={item.confidenceLevel} pct={item.confidencePct} />
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">{item.adValoremPercent}%</td>
                  {hasAnyFob ? (
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {item.fobValue > 0
                        ? formatCurrencyAmount(item.currencyCode, item.fobValue, {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 2,
                          })
                        : '—'}
                    </td>
                  ) : null}
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <StatusPill
                        variant={item.status}
                        label={item.merceologyStatus === 'PENDING_MERCEOLOGY' ? 'Pendiente Merceología' : undefined}
                      />
                      {missingCount > 0 ? (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Faltan {missingCount} {missingCount === 1 ? 'dato' : 'datos'}
                        </span>
                      ) : null}
                      {hasAlert ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                          <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                          Alerta
                        </span>
                      ) : null}
                    </div>
                  </td>
                  {onOpenDossier ? (
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        aria-label={`Ver dictamen ítem ${item.lineNumber}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDossier(item.lineNumber);
                        }}
                        className="inline-flex cursor-pointer items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium text-accent-brand transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
                      >
                        <span>Dictamen</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TablePaginationBar
        totalItems={items.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(nextSize) => {
          setPageSize(nextSize);
          setPage(1);
        }}
      />
    </section>
  );
}
