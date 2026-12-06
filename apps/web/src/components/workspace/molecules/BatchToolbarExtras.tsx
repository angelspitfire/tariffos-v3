'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Download, FileText } from 'lucide-react';

export interface BatchMetaChip {
  label: string;
  value: string;
}

const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';
const PRIORITY_LABELS = ['Factura / Ref', 'Consignatario', 'Total declarado'];

export function BatchExportMenu({
  disabled,
  onExportCsv,
  onExportPdf,
}: {
  disabled: boolean;
  onExportCsv?: () => void;
  onExportPdf?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!onExportCsv && !onExportPdf) return null;

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
      >
        <Download className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
        <span>Exportar</span>
        <ChevronDown className="h-3 w-3 text-ink-muted" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1.5 min-w-44 rounded-card border border-border-subtle bg-surface-panel p-1 shadow-elev-2"
        >
          {onExportCsv ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onExportCsv(); }}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-field px-3 py-2 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
            >
              <Download className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              Exportar CSV
            </button>
          ) : null}
          {onExportPdf ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onExportPdf(); }}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-field px-3 py-2 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
            >
              <FileText className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              Resumen PDF
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function BatchDocumentMetaStrip({ items }: { items: readonly BatchMetaChip[] }) {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) return null;

  const prioritized = [
    ...items.filter((i) => PRIORITY_LABELS.includes(i.label)),
    ...items.filter((i) => !PRIORITY_LABELS.includes(i.label)),
  ];
  const preview = prioritized.slice(0, 3);

  return (
    <div className="rounded-lg border border-border-hairline bg-surface-muted/40 px-3 py-2 text-xs">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded text-left ${FOCUS_RING}`}
      >
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="shrink-0 text-[11px] font-medium text-ink-muted">Datos del documento</span>
          {!expanded ? (
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[11px] text-ink-primary">
              {preview.map((chip, idx) => (
                <span key={chip.label} className="inline-flex min-w-0 items-center gap-1.5">
                  {idx > 0 ? <span aria-hidden="true" className="text-ink-subtle">·</span> : null}
                  <span className="truncate font-medium" title={`${chip.label}: ${chip.value}`}>{chip.value}</span>
                </span>
              ))}
            </span>
          ) : null}
        </span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
        )}
      </button>
      {expanded ? (
        <dl className="tos-disclosure-in mt-2 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border-hairline pt-2 sm:grid-cols-3 lg:grid-cols-5">
          {items.map((chip) => (
            <div key={chip.label} className="min-w-0">
              <dt className="text-[10px] font-medium tracking-wide text-ink-muted uppercase">{chip.label}</dt>
              <dd className="truncate font-medium text-ink-primary" title={chip.value}>{chip.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
