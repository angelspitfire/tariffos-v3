'use client';

import { AlertTriangle, ArrowRight, CheckCircle2, FileSpreadsheet, Layers } from 'lucide-react';
import type { A2UIDocumentSummaryComponent } from '@tariffos/shared-types';
import { isZeroDeclaredValue } from '@/lib/workspace/eve-document-meta-fallback';

interface DocumentSummaryCardProps {
  component: A2UIDocumentSummaryComponent;
  classifiedCount?: number;
  pendingCount?: number;
  onOpenBatch?: () => void;
}

function BatchSemaphorePills({
  classifiedCount,
  pendingCount,
}: {
  classifiedCount: number;
  pendingCount: number;
}) {
  if (classifiedCount <= 0 && pendingCount <= 0) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium tabular-nums">
      {classifiedCount > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-success-border)] bg-[var(--color-success-soft)] px-2 py-0.5 text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
          {classifiedCount} {classifiedCount === 1 ? 'listo' : 'listos'}
        </span>
      ) : null}
      {pendingCount > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          {pendingCount} {pendingCount === 1 ? 'requiere aclaración' : 'requieren aclaración'}
        </span>
      ) : null}
    </div>
  );
}

export function DocumentSummaryCard({
  component,
  classifiedCount = 0,
  pendingCount = 0,
  onOpenBatch,
}: DocumentSummaryCardProps) {
  const hasPending = pendingCount > 0;
  const ctaLabel = hasPending
    ? `Resolver ${pendingCount} ${pendingCount === 1 ? 'pendiente' : 'pendientes'}`
    : 'Abrir Lote';

  return (
    <section className="tos-msg-in rounded-card border border-border-subtle border-t-2 border-t-accent-brand/85 bg-surface-panel p-4 shadow-[var(--shadow-workspace-card)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-ink-primary">
                {component.documentReference}
              </span>
              {component.docTypesDetected.map((dt) => (
                <span
                  key={dt}
                  className="rounded-md bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
                >
                  {dt}
                </span>
              ))}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-muted tabular-nums">
              <span>{component.itemsCount} ítems</span>
              {component.routeOrIncoterm ? <span>{component.routeOrIncoterm}</span> : null}
              {component.totalDeclaredValue && !isZeroDeclaredValue(component.totalDeclaredValue) ? (
                <span className="font-mono text-ink-secondary tabular-nums">{component.totalDeclaredValue}</span>
              ) : null}
              {component.grossWeight ? <span>{component.grossWeight}</span> : null}
            </div>
            <BatchSemaphorePills classifiedCount={classifiedCount} pendingCount={pendingCount} />
          </div>
        </div>

        {component.isBatch && onOpenBatch ? (
          <button
            type="button"
            onClick={onOpenBatch}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent-brand px-3.5 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-btn-lit)] transition-[background-color,box-shadow] hover:bg-accent-brand-hover hover:shadow-[var(--shadow-btn-lit-hover)] focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            {hasPending ? null : <Layers className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{ctaLabel}</span>
            {hasPending ? <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /> : null}
          </button>
        ) : null}
      </div>
    </section>
  );
}
