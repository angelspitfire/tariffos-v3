'use client';

import { memo, useMemo, type CSSProperties } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { useCanvasActions } from '../context/CanvasActionsContext';
import { useWorkspaceSession } from '../context/WorkspaceSessionContext';
import { useIsDesktopLg } from '../hooks/use-is-desktop-lg';
import { BatchProgressBanner } from '../molecules/BatchProgressBanner';
import { WorkspaceMobilePaneTabs } from '../molecules/WorkspaceMobilePaneTabs';
import { ProcessHubView } from './ProcessHubView';
import { ThreadSlotItem } from './ThreadSlotItem';
import { WorkspaceCanvasPane } from './WorkspaceCanvasPane';
import { WorkspaceHeader48 } from './WorkspaceHeader48';

const EMPTY_MESSAGES: WorkspaceMessage[] = [];

function resolveChatColumnClass(showCanvas: boolean, canvasFullscreen: boolean, mobilePane: 'chat' | 'canvas'): string {
  if (canvasFullscreen) return 'hidden';
  if (showCanvas && mobilePane === 'canvas') {
    return 'flex min-w-0 shrink-0 flex-col lg:min-h-0 lg:w-[var(--chat-w)] lg:flex-none';
  }
  const splitWidth = showCanvas ? 'lg:w-[var(--chat-w)] lg:flex-none' : '';
  return `flex min-h-0 min-w-0 flex-1 flex-col ${splitWidth}`;
}

function WorkspaceAnalyticsMain() {
  const s = useWorkspaceSession();
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader48 canvasAvailable={false} canvasVisible={false} onToggleCanvas={() => undefined} />
      <main id="workspace-main" className="min-h-0 min-w-0 flex-1">
        <ProcessHubView
          threads={s.threads} agencyRole={s.agencyRole} approvalWorkflowMode={s.profile.approvalWorkflowMode}
          isTrialPlan={Boolean(s.plan.isTrial && !s.plan.isUnlimited)}
          currentUserId={s.team.currentUser?.userId} teamMembers={s.team.members}
          onAssignProcess={s.onAssignProcess} onMoveStatus={s.onMoveStatus} onRestoreProcess={s.onRestoreProcess}
          onUpdateClientRef={s.onUpdateThreadClientRef} onQuickSealProcess={s.onQuickSealProcess}
          onExportProcessPdf={s.onExportProcessPdf} onOpenProcess={s.onSelectThread}
          onArchiveProcess={s.onArchiveProcess} onNewThread={s.onNewThread} onClose={() => s.setAnalyticsOpen(false)}
        />
      </main>
    </div>
  );
}

function WorkspaceSplitChatColumn() {
  const s = useWorkspaceSession();
  const c = useCanvasActions();
  const isDesktopLg = useIsDesktopLg();
  const headerCanvasVisible = isDesktopLg ? c.showCanvas : c.showCanvas && c.mobilePane === 'canvas';
  const handleToggleCanvas = isDesktopLg
    ? c.onToggleFromHeader
    : () => {
        if (c.showCanvas && c.mobilePane === 'canvas') {
          c.onCloseCanvas();
        } else {
          c.onSelectMobilePane('canvas');
        }
      };
  const chatStyle = c.showCanvas && !c.canvasFullscreen ? ({ '--chat-w': `${c.chatWidthPct}%` } as CSSProperties) : undefined;
  const banner = useMemo(
    () =>
      s.showInlineBatchBanner && s.batchBanner ? (
        <BatchProgressBanner
          fileName={s.batchBanner.fileName} totalItems={s.batchBanner.totalItems}
          connectionStatus={s.batchBanner.connectionStatus} progress={s.batchBanner.progress}
          onDismiss={s.onDismissBatchBanner}
        />
      ) : null,
    [s.showInlineBatchBanner, s.batchBanner, s.onDismissBatchBanner],
  );
  const emptyQueue = useMemo(
    () =>
      s.showDemoFallback
        ? undefined
        : {
            threads: s.visibleThreads,
            agencyRole: s.agencyRole,
            currentUserId: s.team.currentUser?.userId,
            onSelectThread: s.onSelectThread,
            onOpenProcessHub: () => s.setAnalyticsOpen(true),
          },
    [s.showDemoFallback, s.visibleThreads, s.agencyRole, s.team.currentUser?.userId, s.onSelectThread, s.setAnalyticsOpen],
  );

  return (
    <div style={chatStyle} className={resolveChatColumnClass(c.showCanvas, c.canvasFullscreen, c.mobilePane)}>
      <WorkspaceHeader48
        canvasAvailable={c.hasCanvas}
        canvasVisible={headerCanvasVisible} canvasReadyCount={c.readyAlertCount}
        canvasGenerating={c.isGeneratingInCanvas}
        clientRef={s.visibleActiveThread?.clientRef ?? null}
        onChangeClientRef={s.visibleActiveThread && !s.showDemoFallback ? (val) => s.onUpdateThreadClientRef(s.visibleActiveThread!.id, val) : undefined}
        presencePeers={s.presencePeers}
        onToggleCanvas={handleToggleCanvas}
      />
      <div className={c.showCanvas && c.mobilePane === 'canvas' ? 'hidden min-h-0 min-w-0 flex-1 flex-col lg:flex' : 'flex min-h-0 min-w-0 flex-1 flex-col'}>
        {s.slots.map((slot) => {
          const isActive = slot.slotKey === s.activeSlotKey;
          const thread = slot.threadId ? s.threadsById.get(slot.threadId) : undefined;
          const persistedMessages = isActive && s.showDemoFallback ? s.demoThread.messages : (thread?.messages ?? EMPTY_MESSAGES);
          const eveSessionId = isActive && s.showDemoFallback ? null : (thread?.eveSessionId ?? slot.eveSessionId ?? null);
          return (
            <ThreadSlotItem
              key={slot.slotKey}
              slotKey={slot.slotKey}
              isActive={isActive}
              eveSessionId={eveSessionId}
              persistedMessages={persistedMessages}
              banner={banner}
              emptyQueue={emptyQueue}
            />
          );
        })}
      </div>
    </div>
  );
}

function WorkspaceSplitCanvasColumn() {
  const c = useCanvasActions();
  const reduceMotion = useReducedMotion();
  const mobileVisible = c.mobilePane === 'canvas';

  return (
    <m.div
      key="workspace-canvas-column"
      initial={reduceMotion ? false : { opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, x: 20 }}
      transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
      className={`flex min-h-0 min-w-0 flex-1 will-change-[transform,opacity] ${mobileVisible ? 'flex' : 'hidden lg:flex'}`}
    >
      {!c.canvasFullscreen ? (
        <div
          role="separator" aria-orientation="vertical" aria-label="Redimensionar panel de tarea y dictamen"
          aria-valuemin={26} aria-valuemax={68} aria-valuenow={Math.round(c.chatWidthPct)} tabIndex={0}
          onPointerDown={c.onStartResize} onKeyDown={c.onResizeKeyDown}
          className="no-print relative hidden w-1.5 shrink-0 cursor-col-resize bg-transparent transition-colors after:absolute after:inset-y-0 after:-inset-x-1.5 hover:bg-accent-brand/40 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none lg:block"
        />
      ) : null}
      <section
        className={`min-h-0 min-w-0 flex-1 bg-surface-panel ${
          c.canvasFullscreen
            ? 'fixed inset-0 z-40 h-full lg:static lg:z-auto lg:h-auto lg:overflow-hidden lg:border-l lg:border-border-subtle'
            : 'h-full overflow-hidden lg:h-auto lg:border-l lg:border-border-subtle'
        }`}
      >
        <WorkspaceCanvasPane />
      </section>
    </m.div>
  );
}

/** Renders either the analytics process hub or the split chat + contextual Canvas columns. */
export const WorkspaceMainBody = memo(function WorkspaceMainBody() {
  const s = useWorkspaceSession();
  const c = useCanvasActions();

  if (s.analyticsOpen) return <WorkspaceAnalyticsMain />;

  return (
    <main id="workspace-main" className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div data-workspace-split-row="true" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <WorkspaceSplitChatColumn />
        <AnimatePresence initial={false}>
          {c.showCanvas ? <WorkspaceSplitCanvasColumn /> : null}
        </AnimatePresence>
      </div>
      {c.hasCanvas && !c.canvasFullscreen ? (
        <WorkspaceMobilePaneTabs
          activePane={c.mobilePane}
          canvasLabel={c.mobileCanvasLabel}
          onSelectPane={c.onSelectMobilePane}
        />
      ) : null}
    </main>
  );
});
