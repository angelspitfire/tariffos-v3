'use client';

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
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
  const [prevDisabled, setPrevDisabled] = useState(disabled);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pendingFocusRef = useRef<'first' | 'last' | null>(null);

  if (disabled !== prevDisabled) {
    setPrevDisabled(disabled);
    if (disabled) setOpen(false);
  }
  const isOpen = open && !disabled;

  useEffect(() => {
    if (!isOpen) return;
    const target = pendingFocusRef.current ?? 'first';
    pendingFocusRef.current = null;
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => Boolean(el));
    (target === 'last' ? items[items.length - 1] : items[0])?.focus();

    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  if (!onExportCsv && !onExportPdf) return null;

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled || isOpen) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      pendingFocusRef.current = e.key === 'ArrowUp' ? 'last' : 'first';
      setOpen(true);
    }
  };

  const menuItems = [
    onExportCsv ? { key: 'csv', label: 'Exportar CSV', Icon: Download, onPick: onExportCsv } : null,
    onExportPdf ? { key: 'pdf', label: 'Resumen PDF', Icon: FileText, onPick: onExportPdf } : null,
  ].filter((item): item is { key: string; label: string; Icon: typeof Download; onPick: () => void } => Boolean(item));

  const moveFocus = (items: HTMLButtonElement[], idx: number) => items[(idx + items.length) % items.length]?.focus();

  const handleMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key === 'Tab') { setOpen(false); return; }
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => Boolean(el));
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(items, idx + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveFocus(items, idx - 1); }
    else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus(); }
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => {
          if (disabled) return;
          if (!isOpen) pendingFocusRef.current = 'first';
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
      >
        <Download className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
        <span>Exportar</span>
        <ChevronDown className="h-3 w-3 text-ink-muted" aria-hidden="true" />
      </button>
      {isOpen ? (
        <div
          role="menu"
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 z-20 mt-1.5 min-w-44 rounded-card border border-border-subtle bg-surface-panel p-1 shadow-elev-2"
        >
          {menuItems.map(({ key, label, Icon, onPick }, idx) => (
            <button
              key={key}
              ref={(el) => { itemRefs.current[idx] = el; }}
              type="button"
              role="menuitem"
              onClick={() => { if (!disabled) { setOpen(false); onPick(); } }}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-field px-3 py-2 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
            >
              <Icon className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              {label}
            </button>
          ))}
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
