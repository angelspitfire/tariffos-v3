'use client';

import { FolderOpen, LayoutGrid, Moon, PanelLeft, Plus, Sun } from 'lucide-react';
import type { JurisdictionConfig } from '@tariffos/shared-types';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import { useCloudUsageSnapshot } from '@/lib/workspace/use-cloud-usage';
import type { ProcessPresencePeer } from '@/lib/workspace/use-process-presence';
import { useOptionalWorkspaceSession } from '../context/WorkspaceSessionContext';
import { ProcessPresenceBadge } from '../atoms/ProcessPresenceBadge';
import { BackgroundTasksPill } from '../molecules/BackgroundTasksPill';
import { ClientRefInlineChip } from '../molecules/ClientRefInlineChip';
import { JurisdictionPopoverSelector } from '../molecules/JurisdictionPopoverSelector';
import { WorkspaceAccountStatusBanner } from '../molecules/WorkspaceAccountStatusBanner';

export interface WorkspaceHeader48Props {
  jurisdiction?: JurisdictionConfig;
  isDark?: boolean;
  canvasAvailable: boolean;
  canvasVisible: boolean;
  canvasReadyCount?: number;
  canvasGenerating?: boolean;
  filesCount?: number;
  clientRef?: string | null;
  presencePeers?: readonly ProcessPresencePeer[];
  backgroundTasks?: readonly UnifiedLiveTask[];
  onSelectBackgroundTask?: (task: UnifiedLiveTask) => void;
  onChangeClientRef?: (nextValue: string | null) => void;
  onOpenMobileSidebar?: () => void;
  onChangeJurisdiction?: (jurisdictionId: string) => void;
  onToggleTheme?: () => void;
  onToggleCanvas: () => void;
  onOpenFilesPanel?: () => void;
  onNewThread?: () => void;
}

const ICON_BTN =
  'tos-tactile relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

const EMPTY_PRESENCE_PEERS: readonly ProcessPresencePeer[] = [];
const EMPTY_BACKGROUND_TASKS: readonly UnifiedLiveTask[] = [];

function resolveCanvasToggleLabel(visible: boolean, generating: boolean, readyCount: number): string {
  if (visible) return 'Ocultar panel Canvas';
  if (generating) return 'Mostrar panel Canvas (generando…)';
  if (readyCount > 0) return `Mostrar panel Canvas (${readyCount} listo)`;
  return 'Mostrar panel Canvas';
}

function HeaderCanvasButton({
  visible,
  readyCount,
  generating,
  onToggle,
}: {
  visible: boolean;
  readyCount: number;
  generating: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={visible}
      aria-label={resolveCanvasToggleLabel(visible, generating, readyCount)}
      className={`tos-tactile relative inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
        visible
          ? 'border-accent-border bg-accent-soft text-accent-ink'
          : 'border-border-subtle bg-surface-panel text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
      }`}
    >
      <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">Canvas</span>
      {!visible && generating ? (
        <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface-panel bg-accent-brand tos-live-dot" aria-hidden="true" />
      ) : !visible && readyCount > 0 ? (
        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-brand px-1 font-mono text-[9px] font-semibold text-white tabular-nums tos-live-dot">
          {readyCount}
        </span>
      ) : null}
    </button>
  );
}

function resolveHeaderProps(
  props: WorkspaceHeader48Props,
  s: ReturnType<typeof useOptionalWorkspaceSession>,
) {
  return {
    jurisdiction: props.jurisdiction ?? s?.jurisdiction,
    onChangeJurisdiction: props.onChangeJurisdiction ?? s?.onChangeJurisdiction,
    isDark: props.isDark ?? s?.isDark ?? false,
    filesCount: props.filesCount ?? s?.filesCount ?? 0,
    presencePeers: props.presencePeers ?? EMPTY_PRESENCE_PEERS,
    backgroundTasks: props.backgroundTasks ?? s?.backgroundTasks ?? EMPTY_BACKGROUND_TASKS,
    onSelectBackgroundTask: props.onSelectBackgroundTask ?? s?.onSelectBackgroundTask,
    onOpenMobileSidebar: props.onOpenMobileSidebar ?? (() => s?.setMobileDrawerOpen(true)),
    onToggleTheme: (props.onToggleTheme ?? s?.onToggleTheme)!,
    onOpenFilesPanel: props.onOpenFilesPanel ?? (s ? () => s.setFilesPanelOpen(true) : undefined),
    onNewThread: props.onNewThread ?? s?.onNewThread,
  };
}

/** 48px chat-column header matching mockup toolbar: client ref, presence, theme, files, and canvas toggle. */
export function WorkspaceHeader48(props: WorkspaceHeader48Props) {
  const s = useOptionalWorkspaceSession();
  const cloudUsage = useCloudUsageSnapshot();
  const {
    jurisdiction, onChangeJurisdiction, isDark, filesCount, presencePeers, backgroundTasks, onSelectBackgroundTask,
    onOpenMobileSidebar, onToggleTheme, onOpenFilesPanel, onNewThread,
  } = resolveHeaderProps(props, s);
  const { canvasAvailable, canvasVisible, canvasReadyCount = 0, canvasGenerating = false, clientRef, onChangeClientRef, onToggleCanvas } = props;

  return (
    <>
      <header className="no-print relative z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-surface-panel px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" data-workspace-sidebar-launcher="true" onClick={onOpenMobileSidebar} aria-label="Alternar historial de tareas" className={`${ICON_BTN} lg:hidden`}>
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          {jurisdiction && onChangeJurisdiction ? (
            <JurisdictionPopoverSelector jurisdiction={jurisdiction} onChangeJurisdiction={onChangeJurisdiction} />
          ) : null}
          {onChangeClientRef ? <ClientRefInlineChip value={clientRef} onSave={onChangeClientRef} /> : null}
          <ProcessPresenceBadge peers={presencePeers} />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <BackgroundTasksPill tasks={backgroundTasks} onSelectTask={onSelectBackgroundTask} />
          <button type="button" onClick={onToggleTheme} aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} className={`${ICON_BTN} group`}>
            {isDark ? (
              <Sun className="h-4 w-4 transition-transform duration-200 motion-safe:group-hover:rotate-12" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 transition-transform duration-200 motion-safe:group-hover:-rotate-12" aria-hidden="true" />
            )}
          </button>
          {onOpenFilesPanel ? (
            <button type="button" onClick={onOpenFilesPanel} aria-label={`Archivos de la tarea (${filesCount})`} className={ICON_BTN}>
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              {filesCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-brand px-1 font-mono text-[9px] font-semibold text-white tabular-nums">
                  {filesCount}
                </span>
              ) : null}
            </button>
          ) : null}
          {canvasAvailable ? (
            <HeaderCanvasButton visible={canvasVisible} readyCount={canvasReadyCount} generating={canvasGenerating} onToggle={onToggleCanvas} />
          ) : null}
          {onNewThread ? (
            <button type="button" onClick={onNewThread} aria-label="Nueva tarea" className="tos-tactile inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-surface-inverted px-3 text-xs font-semibold text-ink-on-inverted hover:bg-surface-inverted-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none lg:hidden">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nueva
            </button>
          ) : null}
        </div>
      </header>
      <WorkspaceAccountStatusBanner usage={cloudUsage} />
    </>
  );
}
