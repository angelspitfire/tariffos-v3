'use client';

import type { CSSProperties } from 'react';
import { canConfigureApprovalPolicy } from '@tariffos/shared-types';
import type { useWorkspaceShellController } from '@/lib/workspace/use-workspace-shell-controller';
import { BatchProgressBanner } from '../molecules/BatchProgressBanner';
import { WorkspaceCanvasSlot } from '../molecules/WorkspaceCanvasSlot';
import { WorkspaceMobilePaneTabs } from '../molecules/WorkspaceMobilePaneTabs';
import { WorkspaceThreadSlot } from '../molecules/WorkspaceThreadSlot';
import { ProcessHubView } from './ProcessHubView';
import { WorkspaceHeader48 } from './WorkspaceHeader48';

export type WorkspaceShellCtrl = ReturnType<typeof useWorkspaceShellController>;

function resolveChatColumnClass(
  showCanvas: boolean,
  canvasFullscreen: boolean,
  mobilePane: 'chat' | 'canvas',
): string {
  const splitWidth = showCanvas && !canvasFullscreen ? 'lg:w-[var(--chat-w)] lg:flex-none' : '';
  const visibility = canvasFullscreen
    ? 'hidden'
    : mobilePane === 'chat' || !showCanvas
      ? 'flex'
      : 'hidden lg:flex';
  return `min-h-0 min-w-0 flex-1 flex-col ${splitWidth} ${visibility}`;
}

function WorkspaceAnalyticsMain({ ctrl }: { ctrl: WorkspaceShellCtrl }) {
  const { team, ws, layout, taskBridge, filesCount, handleSelectBackgroundTask, onNewThread, onSelectThread, handleExportProcessPdf } = ctrl;
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader48
        jurisdiction={ws.jurisdiction} isDark={layout.isDark} canvasAvailable={false} canvasVisible={false}
        filesCount={filesCount} backgroundTasks={taskBridge.backgroundTasks} onSelectBackgroundTask={handleSelectBackgroundTask}
        onOpenMobileSidebar={() => layout.setMobileDrawerOpen(true)} onChangeJurisdiction={ws.setJurisdictionId}
        onToggleTheme={layout.handleToggleTheme} onToggleCanvas={() => undefined}
        onOpenFilesPanel={() => layout.setFilesPanelOpen(true)} onNewThread={onNewThread}
      />
      <main id="workspace-main" className="min-h-0 min-w-0 flex-1">
        <ProcessHubView
          threads={ws.threads} agencyRole={team.role} approvalWorkflowMode={ws.profile.approvalWorkflowMode}
          currentUserId={team.currentUser?.userId} teamMembers={team.members}
          onQuickSealProcess={(id) => ws.approveThreadById(id, team.role)}
          onExportProcessPdf={handleExportProcessPdf} onOpenProcess={onSelectThread}
          onArchiveProcess={ws.archiveThread} onNewThread={onNewThread} onClose={() => layout.setAnalyticsOpen(false)}
        />
      </main>
    </div>
  );
}

function WorkspaceSplitChatColumn({ ctrl }: { ctrl: WorkspaceShellCtrl }) {
  const {
    team, ws, layout, batchJob, taskBridge, canvasCtrl, inlineActions, readOnlyReason, presencePeers,
    threadsById, demoThread, showDemoFallback, visibleThreads, visibleActiveThread, filesCount, hasCanvas,
    showInlineBatchBanner, sendToAgent, onNewThread, onSelectThread, handleSelectBackgroundTask, handleRegisterAgentSend,
  } = ctrl;
  const chatStyle =
    layout.showCanvas && !layout.canvasFullscreen
      ? ({ '--chat-w': `${layout.chatWidthPct}%` } as CSSProperties)
      : undefined;
  const banner =
    showInlineBatchBanner && batchJob.bannerState ? (
      <BatchProgressBanner
        fileName={batchJob.bannerState.fileName} totalItems={batchJob.bannerState.totalItems}
        connectionStatus={batchJob.bannerState.connectionStatus} progress={batchJob.bannerState.progress}
        onDismiss={batchJob.dismissJob}
      />
    ) : null;
  const emptyQueue = showDemoFallback
    ? undefined
    : { threads: visibleThreads, agencyRole: team.role, currentUserId: team.currentUser?.userId, onSelectThread, onOpenProcessHub: () => layout.setAnalyticsOpen(true) };

  return (
    <div style={chatStyle} className={resolveChatColumnClass(layout.showCanvas, layout.canvasFullscreen, layout.mobilePane)}>
      <WorkspaceHeader48
        jurisdiction={ws.jurisdiction} isDark={layout.isDark} canvasAvailable={hasCanvas}
        canvasVisible={layout.showCanvas} canvasReadyCount={canvasCtrl.readyAlertCount}
        canvasGenerating={canvasCtrl.isGeneratingInCanvas} filesCount={filesCount}
        clientRef={visibleActiveThread?.clientRef ?? null}
        onChangeClientRef={visibleActiveThread && !showDemoFallback ? (val) => ws.updateThreadClientRef(visibleActiveThread.id, val) : undefined}
        presencePeers={presencePeers} backgroundTasks={taskBridge.backgroundTasks}
        onSelectBackgroundTask={handleSelectBackgroundTask} onOpenMobileSidebar={() => layout.setMobileDrawerOpen(true)}
        onChangeJurisdiction={ws.setJurisdictionId} onToggleTheme={layout.handleToggleTheme}
        onToggleCanvas={canvasCtrl.toggleFromHeader} onOpenFilesPanel={() => layout.setFilesPanelOpen(true)}
        onNewThread={onNewThread}
      />
      <WorkspaceThreadSlot
        slots={taskBridge.slots} activeSlotKey={taskBridge.activeSlotKey} threadsById={threadsById}
        overrideMessages={showDemoFallback ? demoThread.messages : undefined}
        overrideEveSessionId={showDemoFallback ? null : undefined}
        jurisdictionId={ws.jurisdiction.id} countryCode={ws.jurisdiction.countryCode}
        skuPrecedents={ws.skuPrecedents} pendingAttachments={ws.pendingAttachments} profile={ws.profile}
        inlineActions={inlineActions} readOnlyReason={readOnlyReason} batchBanner={banner} emptyQueue={emptyQueue}
        onAddFiles={(files) => void ws.addFiles(files)} onRemoveAttachment={ws.removeAttachment}
        onConsumeAttachments={ws.consumePendingAttachments}
        onRunSample={(s) => void sendToAgent(s.description)}
        onRunBatchSample={(b) => void sendToAgent(b.promptText, { attachmentsText: b.documentText, isBatchHint: true })}
        onUpdateProfile={ws.updateProfile} onSessionIdDiscovered={taskBridge.handleSessionIdDiscovered}
        onSyncChatMessages={taskBridge.handleSyncChatMessages} onRuntimeStatus={taskBridge.reportSlotStatus}
        onRegisterAgentSend={handleRegisterAgentSend} onNotifyWarning={(msg) => ws.pushToast(msg, 'warning')}
      />
    </div>
  );
}

function WorkspaceSplitCanvasColumn({ ctrl }: { ctrl: WorkspaceShellCtrl }) {
  const { team, ws, layout, canvasCtrl, visibleActiveThread, threadArtifacts, sendToAgent, handleExportPdf, closeCanvas } = ctrl;
  return (
    <WorkspaceCanvasSlot
      components={canvasCtrl.activeComponents} messages={visibleActiveThread?.messages}
      activeTab={canvasCtrl.activeArtifact?.kind ?? ws.activeTab} jurisdiction={ws.jurisdiction}
      profile={ws.profile} artifacts={threadArtifacts}
      activeArtifactId={canvasCtrl.activeMessageId ?? ws.selectedCanvasMsgId}
      canvasArtifacts={canvasCtrl.canvasArtifacts} openTabs={canvasCtrl.openTabs}
      activeArtifactKey={canvasCtrl.activeArtifact?.key ?? null} activePending={canvasCtrl.activePending}
      unseenArtifactKeys={canvasCtrl.unseenKeys} onSelectArtifactTab={canvasCtrl.selectTab}
      onCloseArtifactTab={canvasCtrl.closeTab} onOpenArtifactFromDrawer={canvasCtrl.openFromApp}
      canvasFullscreen={layout.canvasFullscreen} mobileVisible={layout.mobilePane === 'canvas'}
      chatWidthPct={layout.chatWidthPct} onStartResize={layout.handleStartResize}
      onResizeKeyDown={layout.handleResizeKeyDown} onSelectTab={ws.setActiveTab}
      onApproveDossier={() => ws.approveActiveDossier(team.role, { msgId: canvasCtrl.activeMessageId })}
      onRequestDossierReview={(note, assignee, name) =>
        ws.requestDossierReview(note, assignee, name, canvasCtrl.activeMessageId)
      }
      onChangeWorkflowMode={canConfigureApprovalPolicy(team.role) ? ws.setApprovalWorkflowMode : undefined}
      agencyRole={team.role} teamMembers={team.members}
      assignedToUserId={visibleActiveThread?.assignedToUserId ?? null} processEvents={visibleActiveThread?.processEvents}
      onReevaluateSpecs={(specs) => void sendToAgent(`Reevaluar dictamen con ficha actualizada: ${specs.map((s) => `${s.key}: ${s.value}`).join('; ')}`)}
      onSaveSku={() => ws.saveSkuFromMessage()}
      onSaveSignature={(p) => ws.updateProfile({ fullName: p.fullName, brokerLicense: p.brokerLicense, brokerSignatureDataUrl: p.signatureDataUrl })}
      onExportPdf={() => handleExportPdf([...canvasCtrl.activeComponents])}
      onConfirmBatchItem={(line, upd) => ws.confirmBatchItem(line, upd, canvasCtrl.activeMessageId)}
      onAdoptCandidate={(cand) => ws.adoptCandidate(cand, canvasCtrl.activeMessageId)}
      onSelectArtifact={ws.setSelectedCanvasMsgId}
      onToggleFullscreen={() => layout.setCanvasFullscreen((p) => !p)} onCloseCanvas={closeCanvas}
    />
  );
}

/** Renders either the analytics process hub or the split chat + contextual Canvas columns. */
export function WorkspaceMainBody({ ctrl }: { ctrl: WorkspaceShellCtrl }) {
  if (ctrl.layout.analyticsOpen) {
    return <WorkspaceAnalyticsMain ctrl={ctrl} />;
  }

  return (
    <main id="workspace-main" className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <WorkspaceSplitChatColumn ctrl={ctrl} />
        {ctrl.layout.showCanvas ? <WorkspaceSplitCanvasColumn ctrl={ctrl} /> : null}
      </div>
      {ctrl.hasCanvas && !ctrl.layout.canvasFullscreen ? (
        <WorkspaceMobilePaneTabs
          activePane={ctrl.layout.mobilePane}
          canvasLabel={ctrl.mobileCanvasLabel}
          onSelectPane={(pane) => {
            if (pane === 'canvas') ctrl.layout.setCanvasDismissed(false);
            ctrl.layout.setMobilePane(pane);
          }}
        />
      ) : null}
    </main>
  );
}
