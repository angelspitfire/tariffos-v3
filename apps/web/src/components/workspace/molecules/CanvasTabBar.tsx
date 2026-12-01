'use client';

import {
  Bell, Calculator, FileSpreadsheet, FileText, GitCompareArrows, Layers, Maximize2, Minimize2, Network, X,
} from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import type { CanvasArtifactItem, CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';
import { cn } from '@/lib/utils';

export interface CanvasTabBarProps {
  openTabs: readonly CanvasArtifactItem[];
  activeKey: string | null;
  unseenKeys?: readonly string[];
  totalArtifactsCount: number;
  drawerOpen: boolean;
  versionsCount?: number;
  isFullscreen?: boolean;
  onSelectTab: (key: string) => void;
  onCloseTab: (key: string) => void;
  onToggleDrawer: () => void;
  onOpenTimeline?: () => void;
  onToggleFullscreen?: () => void;
  onCloseCanvas?: () => void;
}

const KIND_ICONS: Record<CanvasArtifactKind, typeof FileText> = {
  dossier: FileText,
  calculator: Calculator,
  rgi_comparator: GitCompareArrows,
  batch_manifest: FileSpreadsheet,
  hierarchy: Network,
  regulatory_diff: Bell,
};

const ICON_BTN =
  'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

export function CanvasTabBar({
  openTabs, activeKey, unseenKeys = [], totalArtifactsCount, drawerOpen, versionsCount = 0,
  isFullscreen = false, onSelectTab, onCloseTab, onToggleDrawer, onOpenTimeline, onToggleFullscreen, onCloseCanvas,
}: CanvasTabBarProps) {
  const reduceMotion = useReducedMotion();
  const labelCounts = new Map<string, number>();
  for (const t of openTabs) labelCounts.set(t.kindLabel, (labelCounts.get(t.kindLabel) ?? 0) + 1);

  return (
    <div className="no-print flex h-12 min-w-0 shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-surface-panel px-2.5">
      <button
        type="button"
        onClick={onToggleDrawer}
        aria-label="Abrir drawer de artefactos"
        aria-expanded={drawerOpen}
        aria-controls="canvas-artifact-drawer"
        className={cn(
          'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none',
          drawerOpen
            ? 'border-accent-border bg-accent-soft text-accent-ink'
            : 'border-border-subtle bg-surface-muted/60 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary',
        )}
      >
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Artefactos</span>
        <span className="rounded-full bg-surface-panel px-1.5 font-mono text-[10px] text-ink-primary tabular-nums">{totalArtifactsCount}</span>
      </button>

      <div
        role="tablist"
        tabIndex={0}
        aria-label="Pestañas del Canvas"
        onKeyDown={(e) => {
          if (openTabs.length < 2) return;
          const idx = openTabs.findIndex((t) => t.key === activeKey);
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSelectTab(openTabs[(idx + 1) % openTabs.length]!.key);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSelectTab(openTabs[(idx - 1 + openTabs.length) % openTabs.length]!.key);
          }
        }}
        className="flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
      >
        <AnimatePresence initial={false}>
          {(() => {
            const unseenKeySet = new Set(unseenKeys);
            return openTabs.map((tab) => {
              const isActive = tab.key === activeKey;
              const Icon = KIND_ICONS[tab.kind];
              const showCode = (labelCounts.get(tab.kindLabel) ?? 0) > 1;
              const isUnseen = unseenKeySet.has(tab.key);
              return (
                <m.div
                key={tab.key}
                layout={!reduceMotion}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, scale: 0.94 }}
                transition={{ duration: reduceMotion ? 0 : 0.14 }}
                className="relative flex h-full shrink-0 items-center"
              >
                <div className="group flex items-center rounded-lg px-1 transition-colors hover:bg-surface-muted/70">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-busy={tab.pending ? true : undefined}
                    onClick={() => onSelectTab(tab.key)}
                    onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); onCloseTab(tab.key); } }}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap px-1.5 py-2 text-xs font-medium focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none',
                      isActive ? 'text-accent-ink' : 'text-ink-muted hover:text-ink-primary',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {tab.pending ? (
                      <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent-brand tos-live-dot" aria-label="Generando" />
                    ) : null}
                    <span className={tab.pending ? 'italic' : undefined}>{tab.kindLabel}</span>
                    {showCode ? <span className="font-mono text-[10px] text-ink-subtle tabular-nums">{tab.code.slice(0, 7)}</span> : null}
                    {!tab.pending && isUnseen ? <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent-brand tos-live-dot" aria-label="Nuevo" /> : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCloseTab(tab.key)}
                    aria-label={`Cerrar pestaña ${tab.kindLabel}`}
                    className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
                {isActive ? (
                  <m.span
                    layoutId="canvas-active-tab-underline"
                    transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute right-2 bottom-0 left-2 h-0.5 rounded-full bg-accent-brand"
                  />
                ) : null}
                </m.div>
              );
            });
          })()}
        </AnimatePresence>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {versionsCount >= 2 && onOpenTimeline ? (
          <button
            type="button"
            onClick={onOpenTimeline}
            aria-label="Historial y comparador de versiones"
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface-muted px-2 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <GitCompareArrows className="h-3 w-3 text-accent-ink" aria-hidden="true" />
            <span>v{versionsCount}</span>
          </button>
        ) : null}
        {onToggleFullscreen ? (
          <button type="button" onClick={onToggleFullscreen} aria-label={isFullscreen ? 'Restaurar tamaño del Canvas' : 'Expandir Canvas'} className={ICON_BTN}>
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        ) : null}
        {onCloseCanvas ? (
          <button type="button" onClick={onCloseCanvas} aria-label="Cerrar panel de dictamen" title="Cerrar panel (Esc)" className={ICON_BTN}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
