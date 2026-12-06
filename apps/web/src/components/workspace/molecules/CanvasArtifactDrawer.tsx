'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { Layers, X } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import type { CanvasArtifactItem, CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';
import { DrawerArtifactRow, DrawerSearchControls } from './CanvasArtifactDrawerParts';

export interface CanvasArtifactDrawerProps {
  open: boolean;
  artifacts: readonly CanvasArtifactItem[];
  openKeys: readonly string[];
  activeKey: string | null;
  onSelectArtifact: (artifact: CanvasArtifactItem) => void;
  onClose: () => void;
}

function filterArtifactList(
  artifacts: readonly CanvasArtifactItem[],
  kindFilter: CanvasArtifactKind | 'all',
  rawQuery: string,
): CanvasArtifactItem[] {
  const q = rawQuery.trim().toLowerCase();
  return artifacts.filter(
    (art) =>
      (kindFilter === 'all' || art.kind === kindFilter) &&
      (!q || art.code.toLowerCase().includes(q) || art.title.toLowerCase().includes(q) || art.kindLabel.toLowerCase().includes(q)),
  );
}

function buildDrawerMotionProps(reduceMotion: boolean | null) {
  return {
    backdrop: {
      initial: reduceMotion ? false : { opacity: 0 },
      animate: { opacity: 1 },
      exit: reduceMotion ? undefined : { opacity: 0 },
      transition: { duration: reduceMotion ? 0 : 0.16 },
    },
    panel: {
      initial: reduceMotion ? false : { x: -24, opacity: 0 },
      animate: { x: 0, opacity: 1 },
      exit: reduceMotion ? undefined : { x: -24, opacity: 0 },
      transition: { duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] as const },
    },
  };
}

export function CanvasArtifactDrawer({
  open, artifacts, openKeys, activeKey, onSelectArtifact, onClose,
}: CanvasArtifactDrawerProps) {
  const [filter, setFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<CanvasArtifactKind | 'all'>('all');
  const motionProps = buildDrawerMotionProps(useReducedMotion());
  const handleEscapeClose = useEffectEvent(onClose);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleEscapeClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const presentKinds = Array.from(new Map(artifacts.map((a) => [a.kind, a.kindLabel])).entries());
  const openKeySet = new Set(openKeys);
  const visible = filterArtifactList(artifacts, kindFilter, filter);

  return (
    <AnimatePresence>
      {open ? (
        <div className="no-print absolute inset-0 z-30 flex">
          <m.div {...motionProps.backdrop} onClick={onClose} className="absolute inset-0 bg-black/20" aria-hidden="true" />
          <m.aside
            id="canvas-artifact-drawer"
            data-workspace-dialog="open"
            aria-label="Artefactos de esta tarea"
            {...motionProps.panel}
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
            <DrawerSearchControls
              filter={filter}
              kindFilter={kindFilter}
              presentKinds={presentKinds}
              onChangeFilter={setFilter}
              onChangeKindFilter={setKindFilter}
            />
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              {visible.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-ink-muted">Ningún artefacto coincide con el filtro.</p>
                  {filter || kindFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => { setFilter(''); setKindFilter('all'); }}
                      className="tos-tactile mt-2 inline-flex cursor-pointer items-center rounded-full border border-border-subtle bg-surface-muted px-3 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
                    >
                      Limpiar filtros
                    </button>
                  ) : null}
                </div>
              ) : (
                visible.map((art) => (
                  <DrawerArtifactRow
                    key={art.key}
                    artifact={art}
                    isActive={art.key === activeKey}
                    isOpen={openKeySet.has(art.key)}
                    onSelect={() => { onSelectArtifact(art); onClose(); }}
                  />
                ))
              )}
            </div>
          </m.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
