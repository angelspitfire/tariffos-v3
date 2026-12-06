'use client';

import {
  Bell, Calculator, FileSpreadsheet, FileText, GitCompareArrows, Layers, Maximize2, Minimize2, Network, X,
} from 'lucide-react';
import type { CanvasArtifactItem, CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';
import { cn } from '@/lib/utils';
import { CanvasContextualTriggers } from './CanvasContextualTriggers';
import { useTabClosePositions } from './use-tab-close-positions';

export interface CanvasTabBarProps {
  openTabs: readonly CanvasArtifactItem[];
  activeKey: string | null;
  unseenKeys?: readonly string[];
  totalArtifactsCount: number;
  closedArtifactsCount?: number;
  drawerOpen: boolean;
  versionsCount?: number;
  isFullscreen?: boolean;
  availableContextualKinds?: readonly CanvasArtifactKind[];
  onSelectTab: (key: string) => void;
  onCloseTab: (key: string) => void;
  onToggleDrawer: () => void;
  onOpenContextualKind?: (kind: CanvasArtifactKind) => void;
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

const EMPTY_CONTEXTUAL_KINDS: readonly CanvasArtifactKind[] = [];

export function CanvasTabBar({
  openTabs, activeKey, unseenKeys = [], totalArtifactsCount, closedArtifactsCount, drawerOpen, versionsCount = 0,
  isFullscreen = false, availableContextualKinds = EMPTY_CONTEXTUAL_KINDS, onSelectTab, onCloseTab, onToggleDrawer,
  onOpenContextualKind, onOpenTimeline, onToggleFullscreen, onCloseCanvas,
}: CanvasTabBarProps) {
  const { tablistRef, tabRefs, closeLefts } = useTabClosePositions(openTabs);
  const labelCounts = new Map<string, number>();
  for (const t of openTabs) labelCounts.set(t.kindLabel, (labelCounts.get(t.kindLabel) ?? 0) + 1);
  const unseenKeySet = new Set(unseenKeys);
  const openKinds = new Set(openTabs.map((t) => t.kind));
  const unopenedCount = closedArtifactsCount ?? Math.max(0, totalArtifactsCount - openTabs.length);
  const isSingleQuiet = !drawerOpen && unopenedCount === 0 && openTabs.length <= 1;
  const quietTab = isSingleQuiet ? openTabs[0] : undefined;
  const QuietIcon = quietTab ? KIND_ICONS[quietTab.kind] : null;

  return (
    <div className="no-print flex h-12 min-w-0 shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-surface-panel px-2.5">
      {isSingleQuiet ? (
        quietTab && QuietIcon ? (
          <div aria-busy={quietTab.pending ? true : undefined} className="flex min-w-0 flex-1 items-center gap-1.5 pl-1 text-xs font-medium text-ink-primary">
            <QuietIcon className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
            {quietTab.pending ? <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent-brand tos-live-dot" aria-label="Generando" /> : null}
            <span className={cn('truncate', quietTab.pending && 'italic')}>{quietTab.kindLabel}</span>
          </div>
        ) : <div className="flex-1" />
      ) : (
        <>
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

          <div className="relative flex h-full min-w-0 flex-1 items-center overflow-x-auto [scrollbar-gutter:stable] [mask-image:linear-gradient(90deg,black_calc(100%-12px),transparent)]">
            {openTabs.length > 0 ? (
              <>
                <div
                  ref={tablistRef}
                  role="tablist"
                  aria-label="Pestañas del Canvas"
                  onKeyDown={(e) => {
                    if (openTabs.length < 2) return;
                    const idx = openTabs.findIndex((t) => t.key === activeKey);
                    let nextKey: string | null = null;
                    if (e.key === 'ArrowRight') nextKey = openTabs[(idx + 1) % openTabs.length]!.key;
                    else if (e.key === 'ArrowLeft') nextKey = openTabs[(idx - 1 + openTabs.length) % openTabs.length]!.key;
                    if (nextKey) {
                      e.preventDefault();
                      onSelectTab(nextKey);
                      tabRefs.current.get(nextKey)?.focus();
                    }
                  }}
                  className="flex h-full shrink-0 items-center gap-0.5"
                >
                  {(() => {
                    const hasActiveTab = openTabs.some((t) => t.key === activeKey);
                    return openTabs.map((tab, idx) => {
                      const isActive = tab.key === activeKey;
                      const Icon = KIND_ICONS[tab.kind];
                      const showCode = (labelCounts.get(tab.kindLabel) ?? 0) > 1;
                      const isUnseen = unseenKeySet.has(tab.key);
                      return (
                        <button
                          key={tab.key}
                          ref={(el) => { if (el) tabRefs.current.set(tab.key, el); else tabRefs.current.delete(tab.key); }}
                          type="button"
                          role="tab"
                          tabIndex={isActive || (!hasActiveTab && idx === 0) ? 0 : -1}
                          aria-selected={isActive}
                          aria-busy={tab.pending ? true : undefined}
                          onClick={() => onSelectTab(tab.key)}
                          onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); onCloseTab(tab.key); } }}
                          className={cn(
                            'relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg py-2 pr-7 pl-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-surface-muted/70 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none',
                            isActive ? 'text-accent-ink' : 'text-ink-muted hover:text-ink-primary',
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {tab.pending ? <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent-brand tos-live-dot" aria-label="Generando" /> : null}
                          <span className={tab.pending ? 'italic' : undefined}>{tab.kindLabel}</span>
                          {showCode ? <span className="font-mono text-[10px] text-ink-subtle tabular-nums">{tab.code.slice(0, 7)}</span> : null}
                          {!tab.pending && isUnseen ? <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent-brand tos-live-dot" aria-label="Nuevo" /> : null}
                          {isActive ? <span aria-hidden="true" className="absolute right-2 -bottom-1.5 left-2 h-0.5 rounded-full bg-accent-brand" /> : null}
                        </button>
                      );
                    });
                  })()}
                </div>
                {openTabs.map((tab) => {
                  const left = closeLefts[tab.key];
                  return (
                    <button
                      key={`close-${tab.key}`}
                      type="button"
                      onClick={() => onCloseTab(tab.key)}
                      aria-label={`Cerrar pestaña ${tab.kindLabel}`}
                      style={left !== undefined ? { left } : undefined}
                      className={cn(
                        'inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none',
                        left !== undefined ? 'absolute top-1/2 -translate-y-1/2' : 'relative -ml-6 shrink-0',
                      )}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  );
                })}
              </>
            ) : null}
          </div>
        </>
      )}

      <div className="flex shrink-0 items-center gap-1">
        <CanvasContextualTriggers
          availableKinds={availableContextualKinds}
          openKinds={openKinds}
          onOpenKind={onOpenContextualKind}
        />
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
          <button type="button" onClick={onToggleFullscreen} aria-label={isFullscreen ? 'Restaurar tamaño del Canvas' : 'Expandir Canvas'} className={cn(ICON_BTN, !isFullscreen && 'hidden lg:inline-flex')}>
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
