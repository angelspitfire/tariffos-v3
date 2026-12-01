'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { Bell, Calculator, Check, FileSpreadsheet, FileText, GitCompareArrows, Layers, Network, Search, X } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import type { CanvasArtifactItem, CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';

export interface CanvasArtifactDrawerProps {
  open: boolean;
  artifacts: readonly CanvasArtifactItem[];
  openKeys: readonly string[];
  activeKey: string | null;
  onSelectArtifact: (artifact: CanvasArtifactItem) => void;
  onClose: () => void;
}

const KIND_ICONS: Record<CanvasArtifactKind, typeof FileText> = {
  dossier: FileText,
  calculator: Calculator,
  rgi_comparator: GitCompareArrows,
  batch_manifest: FileSpreadsheet,
  hierarchy: Network,
  regulatory_diff: Bell,
};

export function CanvasArtifactDrawer({
  open, artifacts, openKeys, activeKey, onSelectArtifact, onClose,
}: CanvasArtifactDrawerProps) {
  const [filter, setFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<CanvasArtifactKind | 'all'>('all');
  const reduceMotion = useReducedMotion();

  const handleEscapeClose = useEffectEvent(onClose);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') handleEscapeClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const presentKinds = Array.from(new Map(artifacts.map((a) => [a.kind, a.kindLabel])).entries());
  const openKeySet = new Set(openKeys);
  const q = filter.trim().toLowerCase();
  const visible = artifacts.filter(
    (art) =>
      (kindFilter === 'all' || art.kind === kindFilter) &&
      (!q || art.code.toLowerCase().includes(q) || art.title.toLowerCase().includes(q) || art.kindLabel.toLowerCase().includes(q)),
  );

  return (
    <AnimatePresence>
      {open ? (
        <div className="no-print absolute inset-0 z-30 flex">
          <m.div
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/20"
            aria-hidden="true"
          />
          <m.aside
            id="canvas-artifact-drawer"
            aria-label="Artefactos de esta tarea"
            initial={reduceMotion ? false : { x: -24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={reduceMotion ? undefined : { x: -24, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-xs flex-col border-r border-border-subtle bg-surface-panel shadow-elev-2"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border-hairline px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <Layers className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                <span>Artefactos de esta tarea ({artifacts.length})</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar drawer de artefactos"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="shrink-0 space-y-2.5 border-b border-border-hairline p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Buscar artefacto en esta tarea"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Buscar por código SA o título…"
                  className="w-full rounded-full border border-border-subtle bg-surface-input py-1.5 pr-8 pl-8 text-xs text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
                />
                {filter ? (
                  <button type="button" onClick={() => setFilter('')} aria-label="Limpiar búsqueda" className="absolute top-2 right-2.5 cursor-pointer text-ink-subtle hover:text-ink-primary">
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setKindFilter('all')}
                  aria-pressed={kindFilter === 'all'}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${kindFilter === 'all' ? 'bg-accent-brand text-white' : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover'}`}
                >
                  Todos
                </button>
                {presentKinds.map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setKindFilter(kind)}
                    aria-pressed={kindFilter === kind}
                    className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${kindFilter === kind ? 'bg-accent-brand text-white' : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              {visible.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-muted">Ningún artefacto coincide con el filtro.</p>
              ) : (
                visible.map((art) => {
                  const Icon = KIND_ICONS[art.kind];
                  const isActive = art.key === activeKey;
                  const isOpen = openKeySet.has(art.key);
                  return (
                    <button
                      key={art.key}
                      type="button"
                      onClick={() => { onSelectArtifact(art); onClose(); }}
                      className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-card border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
                        isActive ? 'border-accent-border bg-accent-soft/50' : 'border-border-subtle bg-surface-panel hover:border-border-strong'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-ink-primary">{art.kindLabel}</span>
                            <span className="font-mono text-[10px] text-accent-ink tabular-nums">{art.code}</span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-ink-muted">{art.title}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {art.sealed ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-seal-ink-border bg-seal-ink-soft px-1.5 py-0.5 text-[10px] font-medium text-seal-ink">
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            Sellado
                          </span>
                        ) : null}
                        {isOpen ? (
                          <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-muted">Abierta</span>
                        ) : null}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </m.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
