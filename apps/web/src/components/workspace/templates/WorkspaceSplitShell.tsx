'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canConfigureApprovalPolicy } from '@tariffos/shared-types';
import { readSelectedPlan } from '@/lib/funnel/funnel-storage';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { extractThreadArtifacts } from '@/lib/workspace/artifact-versions';
import { createReadOnlyDemoThread } from '@/lib/workspace/demo-readonly-thread';
import { exportWorkspaceDossierPdf } from '@/lib/workspace/dossier-pdf';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { computePlanStatus, mergeCloudUsageIntoPlanStatus, resolveWorkspaceReadOnlyReason } from '@/lib/workspace/plan-status';
import { useAgencyTeam } from '@/lib/workspace/use-agency-team';
import { useBatchJob } from '@/lib/workspace/use-batch-job';
import { useCloudUsageState } from '@/lib/workspace/use-cloud-usage';
import { usePendingQueryAutorun } from '@/lib/workspace/use-pending-query-autorun';
import { useProcessPresence } from '@/lib/workspace/use-process-presence';
import { useWorkspaceShortcuts } from '@/lib/workspace/use-workspace-shortcuts';
import { useWorkspaceShellLayout } from '@/lib/workspace/use-split-layout';
import { useWorkspaceState } from '@/lib/workspace/use-workspace-state';
import { useWorkspaceCanvasController } from '@/lib/workspace/use-workspace-canvas-controller';
import { useWorkspaceTaskBridge } from '@/lib/workspace/use-workspace-task-bridge';
import { useWorkspaceThreadActions } from '@/lib/workspace/use-workspace-thread-actions';
import { useWorkspaceUrlSync } from '@/lib/workspace/use-workspace-url-sync';
import { ProcessHubView } from '../organisms/ProcessHubView';
import { WorkspaceHeader48 } from '../organisms/WorkspaceHeader48';
import { WorkspaceToastBanner } from '../atoms/WorkspaceToastBanner';
import { BatchProgressBanner } from '../molecules/BatchProgressBanner';
import { WorkspaceCanvasSlot } from '../molecules/WorkspaceCanvasSlot';
import { WorkspaceMobilePaneTabs } from '../molecules/WorkspaceMobilePaneTabs';
import { WorkspaceModalsSlot } from '../molecules/WorkspaceModalsSlot';
import { WorkspaceSidebarSlot } from '../molecules/WorkspaceSidebarSlot';
import { WorkspaceThreadSlot } from '../molecules/WorkspaceThreadSlot';

const EMPTY_MESSAGES: readonly WorkspaceMessage[] = [];

export function WorkspaceSplitShell() {
  const team = useAgencyTeam();
  const ws = useWorkspaceState({ currentUser: team.currentUser });
  const [planId, setPlanId] = useState('pilot');
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const agentSendRef = useRef<((text: string) => void) | null>(null);
  const { usage: cloudUsage, loaded: cloudUsageLoaded } = useCloudUsageState();
  const readOnlyReason = resolveWorkspaceReadOnlyReason(cloudUsage);
  const demoThread = createReadOnlyDemoThread();
  const showDemoFallback = Boolean(readOnlyReason) && ws.threads.length === 0;
  const visibleThreads = useMemo(() => (showDemoFallback ? [demoThread] : ws.threads), [demoThread, showDemoFallback, ws.threads]);
  const visibleActiveThread = showDemoFallback ? demoThread : ws.activeThread;
  const visibleCanvasComponents = showDemoFallback ? (demoThread.messages[1]?.envelope?.canvasComponents ?? []) : ws.canvasComponents;
  const presencePeers = useProcessPresence({ threadId: visibleActiveThread?.id ?? null, currentUser: team.currentUser });

  const batchJob = useBatchJob({
    jurisdiction: ws.jurisdiction, deepMode: ws.profile.detailLevel === 'exhaustive', approvalWorkflowMode: ws.profile.approvalWorkflowMode,
    onBatchCompleted: (msg, targetThreadId) => {
      const id = ws.ingestExternalMessage(msg, targetThreadId);
      bridgeRef.current?.bindSlotThread(bridgeRef.current.activeSlotKey, id);
      if (targetThreadId && targetThreadId !== ws.activeThreadId) {
        ws.pushToast(`Lote listo en otra conversación.`, 'success', { actionLabel: 'Abrir', onAction: () => onSelectThreadRef.current(targetThreadId), durationMs: 6000 });
      }
    },
    pushToast: ws.pushToast,
  });

  const bridgeRef = useRef<ReturnType<typeof useWorkspaceTaskBridge> | null>(null);
  const onSelectThreadRef = useRef<(id: string) => void>(() => {});
  const taskBridge = useWorkspaceTaskBridge({
    threads: ws.threads, visibleThreads, activeThreadId: visibleActiveThread?.id ?? null, analyticsOpen, showDemoFallback,
    batchBanner: batchJob.bannerState, bindEveSessionId: ws.bindEveSessionId, syncChatMessages: ws.syncChatMessages,
    onBatchQueued: (threadId, slotKey, job) => {
      if (ws.threads.some((t) => t.messages.some((m) => m.id === `msg-batch-${job.filingId}`))) return;
      const resolvedThreadId = threadId ?? ws.activeThreadId ?? `thread-eve-${slotKey}`;
      bridgeRef.current?.bindSlotThread(slotKey, resolvedThreadId);
      ws.attachThreadBatchJob(resolvedThreadId, { filingId: job.filingId, fileName: job.fileName, totalItems: job.totalItems, status: 'In progress' });
      batchJob.attachBatchJob({ ...job, threadId: resolvedThreadId });
    },
    onJumpToThread: (id) => onSelectThreadRef.current(id), pushToast: ws.pushToast,
  });
  const attachBatchJob = batchJob.attachBatchJob;
  const activeBatchFilingId = batchJob.activeJob?.filingId ?? null;
  useEffect(() => {
    if (activeBatchFilingId) return;
    const pendingThread = ws.threads.find((t) => t.activeBatchJob && t.activeBatchJob.status !== 'Failed' && !(t.messagesLoaded && t.messages.some((m) => m.id === `msg-batch-${t.activeBatchJob!.filingId}`)));
    if (pendingThread?.activeBatchJob) attachBatchJob({ ...pendingThread.activeBatchJob, threadId: pendingThread.id });
  }, [activeBatchFilingId, attachBatchJob, ws.threads]);

  const threadsById = useMemo(() => new Map(visibleThreads.map((t) => [t.id, t])), [visibleThreads]);
  const hasCanvas = visibleCanvasComponents.length > 0 || taskBridge.pendingArtifacts.length > 0;
  const mobileCanvasLabel = visibleCanvasComponents.some((c) => c.type === 'batch_manifest') || taskBridge.pendingArtifacts.some((p) => p.kind === 'batch_manifest') ? 'Lote' : 'Dictamen';
  const threadArtifacts = extractThreadArtifacts(visibleActiveThread?.messages ?? EMPTY_MESSAGES);
  const filesCount = ws.pendingAttachments.length + (visibleActiveThread?.messages.reduce((acc, m) => acc + (m.attachments?.length ?? 0), 0) ?? 0);
  const layout = useWorkspaceShellLayout({ activeThreadId: visibleActiveThread?.id ?? ws.activeThreadId, hasCanvas, autoOpenCanvas: ws.profile.autoOpenCanvas, themePreference: ws.profile.themePreference, onSaveTheme: (themePreference) => ws.updateProfile({ themePreference }) });
  useEffect(() => { setAnalyticsOpen(layout.analyticsOpen); }, [layout.analyticsOpen]);
  const plan = mergeCloudUsageIntoPlanStatus(computePlanStatus(ws.threads, planId), cloudUsage);

  useEffect(() => { setPlanId(readSelectedPlan()?.planId ?? 'pilot'); }, []);
  const handleExportPdf = (targetComponents = visibleCanvasComponents) => exportWorkspaceDossierPdf(targetComponents, ws.profile, ws.pushToast);
  const closeCanvas = useCallback(() => {
    layout.setCanvasFullscreen(false); layout.setMobilePane('chat');
    if (typeof window === 'undefined' || window.innerWidth >= 1024) layout.setCanvasDismissed(true);
  }, [layout]);
  const canvasCtrl = useWorkspaceCanvasController({
    threadId: visibleActiveThread?.id ?? null, messages: visibleActiveThread?.messages ?? EMPTY_MESSAGES, pendingArtifacts: taskBridge.pendingArtifacts, fallbackComponents: visibleCanvasComponents,
    canvasVisible: layout.showCanvas, autoOpenCanvas: ws.profile.autoOpenCanvas,
    onOpenCanvas: () => { layout.setCanvasDismissed(false); layout.setMobilePane('canvas'); }, onCloseCanvas: closeCanvas,
    setSelectedCanvasMsgId: ws.setSelectedCanvasMsgId, setActiveTab: ws.setActiveTab, pushToast: ws.pushToast,
  });

  const sendToAgent = async (prompt: string, opts?: { attachmentsText?: string; isBatchHint?: boolean }) => {
    if (readOnlyReason) { ws.pushToast(readOnlyReason, 'info'); return; }
    if (agentSendRef.current) { agentSendRef.current(opts?.attachmentsText ? `${prompt}\n\n${opts.attachmentsText}` : prompt); return; }
    await ws.sendClassification(prompt, opts);
  };
  usePendingQueryAutorun({ cloudMode: isCloudModeEnabled(), usageLoaded: cloudUsageLoaded, readOnlyReason, onRunQuery: (q) => void sendToAgent(q) });
  const { inlineActions, signature } = useWorkspaceThreadActions({
    ws, role: team.role, activeMessages: visibleActiveThread?.messages ?? [], readOnlyReason: showDemoFallback ? (readOnlyReason ?? null) : null,
    clientRef: visibleActiveThread?.clientRef ?? null, onChangeClientRef: visibleActiveThread && !showDemoFallback ? (val) => ws.updateThreadClientRef(visibleActiveThread.id, val) : undefined,
    showCanvasFor: canvasCtrl.showCanvasFor, sendToAgent: (prompt) => void sendToAgent(prompt), handleExportPdf: (comps) => handleExportPdf([...(comps ?? canvasCtrl.activeComponents)]),
  });

  const goToChat = () => { layout.setAnalyticsOpen(false); layout.setMobilePane('chat'); };
  const focusComposer = () => { goToChat(); requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-active-thread-slot="true"] textarea[aria-label="Consulta arancelaria o descripción de mercancía"]')?.focus()); };
  const onNewThread = () => { taskBridge.activateNewThread(); ws.startNewThread(); focusComposer(); };
  const onSelectThread = (id: string) => { const t = ws.threads.find((x) => x.id === id); taskBridge.activateThread(id, t?.eveSessionId ?? null, t?.title); void ws.selectThread(id); goToChat(); };
  useEffect(() => { bridgeRef.current = taskBridge; onSelectThreadRef.current = onSelectThread; });
  const handleSelectBackgroundTask = (task: UnifiedLiveTask) => { if (task.threadId) onSelectThread(task.threadId); else if (task.slotKey) { taskBridge.activateSlot(task.slotKey); goToChat(); } };

  useWorkspaceUrlSync({
    activeThreadId: visibleActiveThread?.id ?? ws.activeThreadId, activeTab: ws.activeTab, analyticsOpen: layout.analyticsOpen, hasCanvas: layout.showCanvas,
    onHydrateThread: ws.setActiveThreadId, onHydrateTab: ws.setActiveTab, onHydrateAnalytics: layout.setAnalyticsOpen,
  });
  useWorkspaceShortcuts({
    canvasOpen: layout.showCanvas, hasOpenModal: layout.skuModalOpen || layout.settingsModalOpen || layout.filesPanelOpen,
    onFocusComposer: focusComposer, onNewThread, onCloseCanvas: closeCanvas,
  });
  const handleRegisterAgentSend = useCallback((fn: ((text: string) => void) | null) => { agentSendRef.current = fn; }, []);
  const showInlineBatchBanner = Boolean(batchJob.bannerState && (!batchJob.bannerState.threadId || batchJob.bannerState.threadId === visibleActiveThread?.id));

  return (
    <div className="flex h-dvh overflow-hidden bg-surface-app text-ink-primary">

      {!layout.canvasFullscreen ? (
        <WorkspaceSidebarSlot
          desktopOpen={layout.sidebarOpen} mobileOpen={layout.mobileDrawerOpen} threads={visibleThreads} threadsLoading={ws.threadsLoading} activeThreadId={visibleActiveThread?.id ?? ws.activeThreadId}
          liveTaskByThreadId={taskBridge.liveTaskByThreadId} agencyRole={team.role} profile={ws.profile} plan={plan} skuCount={ws.skuPrecedents.length} dashboardActive={layout.analyticsOpen}
          onToggleDesktop={() => layout.setSidebarOpen((p) => !p)} onCloseMobile={() => layout.setMobileDrawerOpen(false)}
          onNewThread={onNewThread} onSelectThread={onSelectThread} onDeleteThread={(id) => { taskBridge.removeSlotForThread(id); ws.deleteThread(id); }}
          onOpenDashboard={() => layout.setAnalyticsOpen((p) => !p)} onOpenSkuCatalog={() => layout.setSkuModalOpen(true)}
          onOpenSettings={() => layout.setSettingsModalOpen(true)} onChangeApprovalMode={ws.setApprovalWorkflowMode} onSearchRemote={(q) => void ws.searchCloudThreads(q)}
        />
      ) : null}

      {layout.analyticsOpen ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <WorkspaceHeader48
            jurisdiction={ws.jurisdiction} isDark={layout.isDark} canvasAvailable={false} canvasVisible={false} filesCount={filesCount}
            backgroundTasks={taskBridge.backgroundTasks} onSelectBackgroundTask={handleSelectBackgroundTask}
            onOpenMobileSidebar={() => layout.setMobileDrawerOpen(true)} onChangeJurisdiction={ws.setJurisdictionId}
            onToggleTheme={layout.handleToggleTheme} onToggleCanvas={() => undefined} onOpenFilesPanel={() => layout.setFilesPanelOpen(true)} onNewThread={onNewThread}
          />
          <main id="workspace-main" className="min-h-0 min-w-0 flex-1">
            <ProcessHubView
              threads={ws.threads} agencyRole={team.role} approvalWorkflowMode={ws.profile.approvalWorkflowMode} currentUserId={team.currentUser?.userId} teamMembers={team.members}
              onQuickSealProcess={(id) => ws.approveThreadById(id, team.role)}
              onExportProcessPdf={(id) => { const m = [...(ws.threads.find((x) => x.id === id)?.messages ?? [])].reverse().find((x) => x.envelope?.canvasComponents.some((c) => c.type === 'dossier')); if (m?.envelope) handleExportPdf(m.envelope.canvasComponents); }}
              onOpenProcess={onSelectThread} onArchiveProcess={ws.archiveThread} onNewThread={onNewThread} onClose={() => layout.setAnalyticsOpen(false)}
            />
          </main>
        </div>
      ) : (
        <main id="workspace-main" className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <div style={layout.showCanvas && !layout.canvasFullscreen ? ({ '--chat-w': `${layout.chatWidthPct}%` } as React.CSSProperties) : undefined} className={`min-h-0 min-w-0 flex-1 flex-col ${layout.showCanvas && !layout.canvasFullscreen ? 'lg:w-[var(--chat-w)] lg:flex-none' : ''} ${layout.canvasFullscreen ? 'hidden' : layout.mobilePane === 'chat' || !layout.showCanvas ? 'flex' : 'hidden lg:flex'}`}>
              <WorkspaceHeader48
                jurisdiction={ws.jurisdiction} isDark={layout.isDark} canvasAvailable={hasCanvas} canvasVisible={layout.showCanvas} canvasReadyCount={canvasCtrl.readyAlertCount} canvasGenerating={canvasCtrl.isGeneratingInCanvas} filesCount={filesCount}
                clientRef={visibleActiveThread?.clientRef ?? null} onChangeClientRef={visibleActiveThread && !showDemoFallback ? (val) => ws.updateThreadClientRef(visibleActiveThread.id, val) : undefined}
                presencePeers={presencePeers} backgroundTasks={taskBridge.backgroundTasks} onSelectBackgroundTask={handleSelectBackgroundTask}
                onOpenMobileSidebar={() => layout.setMobileDrawerOpen(true)} onChangeJurisdiction={ws.setJurisdictionId} onToggleTheme={layout.handleToggleTheme}
                onToggleCanvas={canvasCtrl.toggleFromHeader} onOpenFilesPanel={() => layout.setFilesPanelOpen(true)} onNewThread={onNewThread}
              />
              <WorkspaceThreadSlot
                slots={taskBridge.slots} activeSlotKey={taskBridge.activeSlotKey} threadsById={threadsById} overrideMessages={showDemoFallback ? demoThread.messages : undefined} overrideEveSessionId={showDemoFallback ? null : undefined}
                jurisdictionId={ws.jurisdiction.id} countryCode={ws.jurisdiction.countryCode} skuPrecedents={ws.skuPrecedents} pendingAttachments={ws.pendingAttachments} profile={ws.profile} inlineActions={inlineActions} readOnlyReason={readOnlyReason}
                batchBanner={showInlineBatchBanner && batchJob.bannerState ? <BatchProgressBanner fileName={batchJob.bannerState.fileName} totalItems={batchJob.bannerState.totalItems} connectionStatus={batchJob.bannerState.connectionStatus} progress={batchJob.bannerState.progress} onDismiss={batchJob.dismissJob} /> : null}
                emptyQueue={showDemoFallback ? undefined : { threads: visibleThreads, agencyRole: team.role, currentUserId: team.currentUser?.userId, onSelectThread, onOpenProcessHub: () => layout.setAnalyticsOpen(true) }}
                onAddFiles={(files) => void ws.addFiles(files)} onRemoveAttachment={ws.removeAttachment} onConsumeAttachments={ws.consumePendingAttachments}
                onRunSample={(s) => void sendToAgent(s.description)} onRunBatchSample={(b) => void sendToAgent(b.promptText, { attachmentsText: b.documentText, isBatchHint: true })} onUpdateProfile={ws.updateProfile}
                onSessionIdDiscovered={taskBridge.handleSessionIdDiscovered} onSyncChatMessages={taskBridge.handleSyncChatMessages} onRuntimeStatus={taskBridge.reportSlotStatus} onRegisterAgentSend={handleRegisterAgentSend} onNotifyWarning={(msg) => ws.pushToast(msg, 'warning')}
              />
            </div>

            {layout.showCanvas ? (
              <WorkspaceCanvasSlot
                components={canvasCtrl.activeComponents} messages={visibleActiveThread?.messages} activeTab={canvasCtrl.activeArtifact?.kind ?? ws.activeTab} jurisdiction={ws.jurisdiction} profile={ws.profile}
                artifacts={threadArtifacts} activeArtifactId={canvasCtrl.activeMessageId ?? ws.selectedCanvasMsgId} canvasArtifacts={canvasCtrl.canvasArtifacts} openTabs={canvasCtrl.openTabs} activeArtifactKey={canvasCtrl.activeArtifact?.key ?? null} activePending={canvasCtrl.activePending} unseenArtifactKeys={canvasCtrl.unseenKeys}
                onSelectArtifactTab={canvasCtrl.selectTab} onCloseArtifactTab={canvasCtrl.closeTab} onOpenArtifactFromDrawer={canvasCtrl.openFromApp} canvasFullscreen={layout.canvasFullscreen} mobileVisible={layout.mobilePane === 'canvas'}
                chatWidthPct={layout.chatWidthPct} onStartResize={layout.handleStartResize} onResizeKeyDown={layout.handleResizeKeyDown} onSelectTab={ws.setActiveTab} onApproveDossier={() => ws.approveActiveDossier(team.role)}
                onRequestDossierReview={ws.requestDossierReview} onChangeWorkflowMode={canConfigureApprovalPolicy(team.role) ? ws.setApprovalWorkflowMode : undefined} agencyRole={team.role} teamMembers={team.members} assignedToUserId={visibleActiveThread?.assignedToUserId ?? null} processEvents={visibleActiveThread?.processEvents}
                onReevaluateSpecs={(specs) => void sendToAgent(`Reevaluar dictamen con ficha actualizada: ${specs.map((s) => `${s.key}: ${s.value}`).join('; ')}`)}
                onSaveSku={() => ws.saveSkuFromMessage()} onSaveSignature={(p) => ws.updateProfile({ fullName: p.fullName, brokerLicense: p.brokerLicense, brokerSignatureDataUrl: p.signatureDataUrl })}
                onExportPdf={() => handleExportPdf([...canvasCtrl.activeComponents])} onConfirmBatchItem={ws.confirmBatchItem} onSelectArtifact={ws.setSelectedCanvasMsgId} onToggleFullscreen={() => layout.setCanvasFullscreen((p) => !p)} onCloseCanvas={closeCanvas}
              />
            ) : null}
          </div>
          {hasCanvas && !layout.canvasFullscreen ? (
            <WorkspaceMobilePaneTabs activePane={layout.mobilePane} canvasLabel={mobileCanvasLabel} onSelectPane={(pane) => { if (pane === 'canvas') layout.setCanvasDismissed(false); layout.setMobilePane(pane); }} />
          ) : null}
        </main>
      )}

      <WorkspaceModalsSlot skuModalOpen={layout.skuModalOpen} filesPanelOpen={layout.filesPanelOpen} settingsModalOpen={layout.settingsModalOpen} skuPrecedents={ws.skuPrecedents} jurisdictionId={ws.jurisdiction.id} jurisdictions={JURISDICTIONS} messages={visibleActiveThread?.messages ?? []} pendingAttachments={ws.pendingAttachments} profile={ws.profile} plan={plan} threads={ws.threads} agencyRole={team.role} team={team} signaturePendingHsCode={signature.pendingHsCode} onSaveSignatureAndSeal={signature.save} onCancelSignature={signature.cancel} onCloseSku={() => layout.setSkuModalOpen(false)} onSaveSku={ws.saveSku} onDeleteSku={ws.deleteSku} onCloseFiles={() => layout.setFilesPanelOpen(false)} onCloseSettings={() => layout.setSettingsModalOpen(false)} onSaveSettings={ws.updateProfile} onClassify={(prompt) => void sendToAgent(prompt)} onClearLocalData={() => void ws.clearLocalData()} onToast={ws.pushToast} />

      <WorkspaceToastBanner toast={ws.toast} />
    </div>
  );
}
