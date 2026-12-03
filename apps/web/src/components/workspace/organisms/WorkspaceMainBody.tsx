'use client';

import { memo, type CSSProperties } from 'react';
import type { WorkspaceAttachment, WorkspaceMessage } from '@/lib/workspace/types';
import { useCanvasActions } from '../context/CanvasActionsContext';
import { useWorkspaceSession } from '../context/WorkspaceSessionContext';
import { BatchProgressBanner } from '../molecules/BatchProgressBanner';
import { WorkspaceMobilePaneTabs } from '../molecules/WorkspaceMobilePaneTabs';
import { EveThreadSurface } from './EveThreadSurface';
import { ProcessHubView } from './ProcessHubView';
import { WorkspaceCanvasPane } from './WorkspaceCanvasPane';
import { WorkspaceHeader48 } from './WorkspaceHeader48';

const EMPTY_ATTACHMENTS: WorkspaceAttachment[] = [];
const EMPTY_MESSAGES: WorkspaceMessage[] = [];
const NOOP_REGISTER_SEND = () => {};
const NOOP_CONSUME = () => EMPTY_ATTACHMENTS;

function resolveChatColumnClass(showCanvas: boolean, canvasFullscreen: boolean, mobilePane: 'chat' | 'canvas'): string {
  const splitWidth = showCanvas && !canvasFullscreen ? 'lg:w-[var(--chat-w)] lg:flex-none' : '';
  const visibility = canvasFullscreen ? 'hidden' : mobilePane === 'chat' || !showCanvas ? 'flex' : 'hidden lg:flex';
  return `min-h-0 min-w-0 flex-1 flex-col ${splitWidth} ${visibility}`;
}

function WorkspaceAnalyticsMain() {
  const s = useWorkspaceSession();
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader48
        jurisdiction={s.jurisdiction} isDark={s.isDark} canvasAvailable={false} canvasVisible={false}
        filesCount={s.filesCount} backgroundTasks={s.backgroundTasks} onSelectBackgroundTask={s.onSelectBackgroundTask}
        onOpenMobileSidebar={() => s.setMobileDrawerOpen(true)} onChangeJurisdiction={s.onChangeJurisdiction}
        onToggleTheme={s.onToggleTheme} onToggleCanvas={() => undefined}
        onOpenFilesPanel={() => s.setFilesPanelOpen(true)} onNewThread={s.onNewThread}
      />
      <main id="workspace-main" className="min-h-0 min-w-0 flex-1">
        <ProcessHubView
          threads={s.threads} agencyRole={s.agencyRole} approvalWorkflowMode={s.profile.approvalWorkflowMode}
          currentUserId={s.team.currentUser?.userId} teamMembers={s.team.members}
          onQuickSealProcess={s.onQuickSealProcess} onExportProcessPdf={s.onExportProcessPdf}
          onOpenProcess={s.onSelectThread} onArchiveProcess={s.onArchiveProcess}
          onNewThread={s.onNewThread} onClose={() => s.setAnalyticsOpen(false)}
        />
      </main>
    </div>
  );
}

function WorkspaceSplitChatColumn() {
  const s = useWorkspaceSession();
  const c = useCanvasActions();
  const chatStyle = c.showCanvas && !c.canvasFullscreen ? ({ '--chat-w': `${c.chatWidthPct}%` } as CSSProperties) : undefined;
  const banner = s.showInlineBatchBanner && s.batchBanner ? (
    <BatchProgressBanner
      fileName={s.batchBanner.fileName} totalItems={s.batchBanner.totalItems}
      connectionStatus={s.batchBanner.connectionStatus} progress={s.batchBanner.progress}
      onDismiss={s.onDismissBatchBanner}
    />
  ) : null;
  const emptyQueue = s.showDemoFallback
    ? undefined
    : { threads: s.visibleThreads, agencyRole: s.agencyRole, currentUserId: s.team.currentUser?.userId, onSelectThread: s.onSelectThread, onOpenProcessHub: () => s.setAnalyticsOpen(true) };

  return (
    <div style={chatStyle} className={resolveChatColumnClass(c.showCanvas, c.canvasFullscreen, c.mobilePane)}>
      <WorkspaceHeader48
        jurisdiction={s.jurisdiction} isDark={s.isDark} canvasAvailable={c.hasCanvas}
        canvasVisible={c.showCanvas} canvasReadyCount={c.readyAlertCount}
        canvasGenerating={c.isGeneratingInCanvas} filesCount={s.filesCount}
        clientRef={s.visibleActiveThread?.clientRef ?? null}
        onChangeClientRef={s.visibleActiveThread && !s.showDemoFallback ? (val) => s.onUpdateThreadClientRef(s.visibleActiveThread!.id, val) : undefined}
        presencePeers={s.presencePeers} backgroundTasks={s.backgroundTasks}
        onSelectBackgroundTask={s.onSelectBackgroundTask} onOpenMobileSidebar={() => s.setMobileDrawerOpen(true)}
        onChangeJurisdiction={s.onChangeJurisdiction} onToggleTheme={s.onToggleTheme}
        onToggleCanvas={c.onToggleFromHeader} onOpenFilesPanel={() => s.setFilesPanelOpen(true)}
        onNewThread={s.onNewThread}
      />
      {s.slots.map((slot) => {
        const isActive = slot.slotKey === s.activeSlotKey;
        const thread = slot.threadId ? s.threadsById.get(slot.threadId) : undefined;
        const persistedMessages = isActive && s.showDemoFallback ? s.demoThread.messages : (thread?.messages ?? EMPTY_MESSAGES);
        const eveSessionId = isActive && s.showDemoFallback ? null : (thread?.eveSessionId ?? slot.eveSessionId ?? null);
        return (
          <div
            key={slot.slotKey}
            data-active-thread-slot={isActive ? 'true' : undefined}
            aria-hidden={isActive ? undefined : true}
            className={isActive ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
          >
            <EveThreadSurface
              eveSessionId={eveSessionId} jurisdictionId={s.jurisdiction.id} countryCode={s.jurisdiction.countryCode}
              approvalWorkflowMode={s.profile.approvalWorkflowMode} defaultIncoterm={s.profile.defaultIncoterm}
              deepMode={s.profile.detailLevel === 'exhaustive'} persistedMessages={persistedMessages}
              skuPrecedents={s.skuPrecedents} pendingAttachments={isActive ? s.pendingAttachments : EMPTY_ATTACHMENTS}
              profile={s.profile} inlineActions={s.inlineActions} readOnlyReason={s.readOnlyReason}
              batchBanner={isActive ? banner : null} emptyQueue={isActive ? emptyQueue : undefined}
              onAddFiles={s.onAddFiles} onRemoveAttachment={s.onRemoveAttachment}
              onConsumeAttachments={isActive ? s.onConsumeAttachments : NOOP_CONSUME}
              onRunSample={s.onRunSample} onRunBatchSample={s.onRunBatchSample} onUpdateProfile={s.onUpdateProfile}
              onSessionIdDiscovered={(sid) => s.onSessionIdDiscovered(slot.slotKey, sid)}
              onSyncMessages={(msgs, latestId) => s.onSyncChatMessages(slot.slotKey, msgs, latestId)}
              onRuntimeStatus={(report) => s.onRuntimeStatus(slot.slotKey, report)}
              onRegisterSend={isActive ? s.onRegisterAgentSend : NOOP_REGISTER_SEND}
              onErrorToast={(msg) => s.onToast(msg, 'warning')}
            />
          </div>
        );
      })}
    </div>
  );
}

function WorkspaceSplitCanvasColumn() {
  const s = useWorkspaceSession();
  const c = useCanvasActions();
  const mobileVisible = c.mobilePane === 'canvas';

  return (
    <>
      {!c.canvasFullscreen ? (
        <div
          role="separator" aria-orientation="vertical" aria-label="Redimensionar panel de tarea y dictamen"
          aria-valuemin={32} aria-valuemax={68} aria-valuenow={Math.round(c.chatWidthPct)} tabIndex={0}
          onPointerDown={c.onStartResize} onKeyDown={c.onResizeKeyDown}
          className="no-print hidden w-1.5 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-accent-brand/40 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none lg:block"
        />
      ) : null}
      <section
        className={`min-h-0 min-w-0 flex-1 bg-surface-panel ${
          c.canvasFullscreen
            ? 'fixed inset-0 z-40 h-full lg:static lg:z-auto lg:h-auto lg:overflow-hidden lg:border-l lg:border-border-subtle'
            : 'h-full overflow-hidden lg:h-auto lg:border-l lg:border-border-subtle'
        } ${mobileVisible ? 'block' : 'hidden lg:block'}`}
      >
        <WorkspaceCanvasPane
          components={c.activeComponents} messages={s.visibleActiveThread?.messages}
          activeTab={c.activeTab} jurisdiction={s.jurisdiction} profile={s.profile}
          artifacts={c.threadArtifacts} activeArtifactId={c.activeArtifactId}
          canvasArtifacts={c.canvasArtifacts} openTabs={c.openTabs}
          activeArtifactKey={c.activeArtifactKey} activePending={c.activePending}
          unseenArtifactKeys={c.unseenArtifactKeys}
          onSelectArtifactTab={c.onSelectArtifactTab} onCloseArtifactTab={c.onCloseArtifactTab}
          onOpenArtifactFromDrawer={c.onOpenArtifactFromDrawer} onSelectTab={c.onSelectTab}
          onApproveDossier={c.onApproveDossier} onRequestDossierReview={c.onRequestDossierReview}
          onChangeWorkflowMode={c.onChangeWorkflowMode} agencyRole={s.agencyRole} teamMembers={s.team.members}
          assignedToUserId={s.visibleActiveThread?.assignedToUserId ?? null} processEvents={s.visibleActiveThread?.processEvents}
          onReevaluateSpecs={c.onReevaluateSpecs} onSaveSku={c.onSaveSku} onSaveSignature={c.onSaveSignature}
          onExportPdf={c.onExportPdf} onConfirmBatchItem={c.onConfirmBatchItem} onAdoptCandidate={c.onAdoptCandidate}
          onSelectArtifact={c.onSelectArtifact} isFullscreen={c.canvasFullscreen}
          onToggleFullscreen={c.onToggleFullscreen} onCloseCanvas={c.onCloseCanvas}
        />
      </section>
    </>
  );
}

/** Renders either the analytics process hub or the split chat + contextual Canvas columns. */
export const WorkspaceMainBody = memo(function WorkspaceMainBody() {
  const s = useWorkspaceSession();
  const c = useCanvasActions();

  if (s.analyticsOpen) return <WorkspaceAnalyticsMain />;

  return (
    <main id="workspace-main" className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <WorkspaceSplitChatColumn />
        {c.showCanvas ? <WorkspaceSplitCanvasColumn /> : null}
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
