'use client';

import { Bell, Calculator, Check, FileSpreadsheet, FileText, GitCompareArrows, Network, Search, X } from 'lucide-react';
import type { CanvasArtifactItem, CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';

const KIND_ICONS: Record<CanvasArtifactKind, typeof FileText> = {
  dossier: FileText,
  calculator: Calculator,
  rgi_comparator: GitCompareArrows,
  batch_manifest: FileSpreadsheet,
  hierarchy: Network,
  regulatory_diff: Bell,
};

export function DrawerSearchControls({
  filter,
  kindFilter,
  presentKinds,
  onChangeFilter,
  onChangeKindFilter,
}: {
  filter: string;
  kindFilter: CanvasArtifactKind | 'all';
  presentKinds: ReadonlyArray<[CanvasArtifactKind, string]>;
  onChangeFilter: (next: string) => void;
  onChangeKindFilter: (next: CanvasArtifactKind | 'all') => void;
}) {
  return (
    <div className="shrink-0 space-y-2.5 border-b border-border-hairline p-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
        <input
          type="text"
          aria-label="Buscar artefacto en esta tarea"
          value={filter}
          onChange={(e) => onChangeFilter(e.target.value)}
          placeholder="Buscar por código SA o título…"
          className="w-full rounded-full border border-border-subtle bg-surface-input py-1.5 pr-8 pl-8 text-base sm:text-xs text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-hidden"
        />
        {filter ? (
          <button type="button" onClick={() => onChangeFilter('')} aria-label="Limpiar búsqueda" className="absolute top-2 right-2.5 cursor-pointer rounded-full text-ink-subtle hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-hidden">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => onChangeKindFilter('all')}
          aria-pressed={kindFilter === 'all'}
          className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${kindFilter === 'all' ? 'bg-accent-brand text-white' : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover'}`}
        >
          Todos
        </button>
        {presentKinds.map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            onClick={() => onChangeKindFilter(kind)}
            aria-pressed={kindFilter === kind}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${kindFilter === kind ? 'bg-accent-brand text-white' : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover'}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DrawerArtifactRow({
  artifact,
  isActive,
  isOpen,
  onSelect,
}: {
  artifact: CanvasArtifactItem;
  isActive: boolean;
  isOpen: boolean;
  onSelect: () => void;
}) {
  const Icon = KIND_ICONS[artifact.kind];
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-card border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-hidden ${
        isActive ? 'border-accent-border bg-accent-soft/50' : 'border-border-subtle bg-surface-panel hover:border-border-strong'
      }`}
    >
      <div className="flex min-w-0 items-start gap-2">
        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-ink-primary">{artifact.kindLabel}</span>
            <span className="font-mono text-[10px] text-accent-ink tabular-nums">{artifact.code}</span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-ink-muted">{artifact.title}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {artifact.sealed ? (
          <span className="inline-flex items-center gap-0.5 rounded-full border border-seal-ink-border bg-seal-ink-soft px-1.5 py-0.5 text-[10px] font-medium text-seal-ink">
            <Check className="h-2.5 w-2.5" aria-hidden="true" />
            Sellado
          </span>
        ) : null}
        {isOpen ? <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-muted">Abierta</span> : null}
      </div>
    </button>
  );
}
