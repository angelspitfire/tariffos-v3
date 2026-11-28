'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readSelectedPlan } from '@/lib/funnel/funnel-storage';
import { isCloudModeEnabled } from '@/lib/runtime-config';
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

export function WorkspaceSplitShell() {
  const team = useAgencyTeam();
  const ws = useWorkspaceState({ currentUser: team.currentUser });
  const [planId, setPlanId] = useState('pilot');
  const [surfaceKey, setSurfaceKey] = useState('eve-new-0');
  const ownedThreadIdRef = useRef<string | null>(null);
  const agentSendRef = useRef<((text: string) => void) | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const { usage: cloudUsage, loaded: cloudUsageLoaded } = useCloudUsageState();
  const readOnlyReason = resolveWorkspaceReadOnlyReason(cloudUsage);
  const demoThread = createReadOnlyDemoThread();
  const showDemoFallback = Boolean(readOnlyReason) && ws.threads.length === 0;
  const visibleThreads = showDemoFallback ? [demoThread] : ws.threads;
  const visibleActiveThread = showDemoFallback ? demoThread : ws.activeThread;
  const visibleCanvasComponents = showDemoFallback ? (demoThread.messages[1]?.envelope?.canvasComponents ?? []) : ws.canvasComponents;
  const presencePeers = useProcessPresence({ threadId: visibleActiveThread?.id ?? null, currentUser: team.currentUser });

  // Remount EveThreadSurface on thread switch, never mid-stream on new bind.
  useEffect(() => {
    const targetId = visibleActiveThread?.id ?? null;
    if (targetId === ownedThreadIdRef.current) return;
    ownedThreadIdRef.current = targetId;
    setSurfaceKey(targetId ? `eve-thread-${targetId}` : `eve-new-${Date.now()}`);
  }, [visibleActiveThread?.id]);

  const batchJob = useBatchJob({
    jurisdiction: ws.jurisdiction, deepMode: ws.profile.detailLevel === 'exhaustive', approvalWorkflowMode: ws.profile.approvalWorkflowMode,
    onBatchCompleted: (msg) => { const boundId = ws.ingestExternalMessage(msg); if (!ownedThreadIdRef.current) ownedThreadIdRef.current = boundId; },
    pushToast: ws.pushToast,
  });

  const hasCanvas = visibleCanvasComponents.length > 0;
  const mobileCanvasLabel = visibleCanvasComponents.some((c) => c.type === 'batch_manifest') ? 'Lote' : 'Dictamen';
  const threadArtifacts = extractThreadArtifacts(visibleActiveThread?.messages ?? []);
  const filesCount = ws.pendingAttachments.length + (visibleActiveThread?.messages.reduce((acc, m) => acc + (m.attachments?.length ?? 0), 0) ?? 0);
  const layout = useWorkspaceShellLayout({ activeThreadId: visibleActiveThread?.id ?? ws.activeThreadId, hasCanvas, autoOpenCanvas: ws.profile.autoOpenCanvas, themePreference: ws.profile.themePreference, onSaveTheme: (themePreference) => ws.updateProfile({ themePreference }) });
  const plan = mergeCloudUsageIntoPlanStatus(computePlanStatus(ws.threads, planId), cloudUsage);

  useEffect(() => { setPlanId(readSelectedPlan()?.planId ?? 'pilot'); }, []);
  const handleExportPdf = (targetComponents = visibleCanvasComponents) => exportWorkspaceDossierPdf(targetComponents, ws.profile, ws.pushToast);
  const closeCanvas = useCallback(() => {
    layout.setCanvasFullscreen(false); layout.setMobilePane('chat');
    if (typeof window === 'undefined' || window.innerWidth >= 1024) layout.setCanvasDismissed(true);
  }, [layout]);
  const canvasCtrl = useWorkspaceCanvasController({
    threadId: visibleActiveThread?.id ?? null, messages: visibleActiveThread?.messages ?? [], fallbackComponents: visibleCanvasComponents,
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
    showCanvasFor: canvasCtrl.showCanvasFor, sendToAgent: (prompt) => void sendToAgent(prompt), handleExportPdf: (comps) => handleExportPdf([...(comps ?? canvasCtrl.activeComponents)]),
  });

  const goToChat = () => { layout.setAnalyticsOpen(false); layout.setMobilePane('chat'); };
  const focusComposer = () => {
    goToChat();
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Consulta arancelaria o descripción de mercancía"]')?.focus());
  };
  const onNewThread = () => { ownedThreadIdRef.current = null; ws.startNewThread(); setSurfaceKey(`eve-new-${Date.now()}`); focusComposer(); };

  useWorkspaceUrlSync({
    activeThreadId: visibleActiveThread?.id ?? ws.activeThreadId, activeTab: ws.activeTab, analyticsOpen: layout.analyticsOpen, hasCanvas: layout.showCanvas,
    onHydrateThread: ws.setActiveThreadId, onHydrateTab: ws.setActiveTab, onHydrateAnalytics: layout.setAnalyticsOpen,
  });
  useWorkspaceShortcuts({
    canvasOpen: layout.showCanvas, hasOpenModal: layout.skuModalOpen || layout.settingsModalOpen || layout.filesPanelOpen,
    onFocusComposer: focusComposer, onNewThread, onCloseCanvas: closeCanvas,
  });
  const onSelectThread = (id: string) => { ownedThreadIdRef.current = id; void ws.selectThread(id); setSurfaceKey(`eve-thread-${id}`); goToChat(); };
  const onTriggerBatch = () => (readOnlyReason ? ws.pushToast(readOnlyReason, 'info') : batchInputRef.current?.click());
  const handleRegisterAgentSend = useCallback((fn: ((text: string) => void) | null) => { agentSendRef.current = fn; }, []);
  const { bindEveSessionId, syncChatMessages } = ws;
  const handleSessionIdDiscovered = useCallback((sid: string) => { ownedThreadIdRef.current = bindEveSessionId(sid); }, [bindEveSessionId]);
  const handleSyncChatMessages = useCallback((msgs: Parameters<typeof syncChatMessages>[0], latestId: string | null) => { ownedThreadIdRef.current = syncChatMessages(msgs, latestId); }, [syncChatMessages]);

  return (
    <div className="flex h-dvh overflow-hidden bg-surface-app text-ink-primary">
      <input ref={batchInputRef} type="file" accept=".xlsx,.csv,.txt,.pdf,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void batchJob.startBatchUpload(file); e.target.value = ''; }} />

      {!layout.canvasFullscreen ? (
        <WorkspaceSidebarSlot
          desktopOpen={layout.sidebarOpen} mobileOpen={layout.mobileDrawerOpen} threads={visibleThreads} threadsLoading={ws.threadsLoading} activeThreadId={visibleActiveThread?.id ?? ws.activeThreadId}
          profile={ws.profile} plan={plan} skuCount={ws.skuPrecedents.length} dashboardActive={layout.analyticsOpen}
          onToggleDesktop={() => layout.setSidebarOpen((p) => !p)} onCloseMobile={() => layout.setMobileDrawerOpen(false)}
          onNewThread={onNewThread} onSelectThread={onSelectThread} onDeleteThread={ws.deleteThread}
          onOpenDashboard={() => layout.setAnalyticsOpen((p) => !p)} onOpenSkuCatalog={() => layout.setSkuModalOpen(true)}
          onOpenSettings={() => layout.setSettingsModalOpen(true)} onChangeApprovalMode={ws.setApprovalWorkflowMode}
          onSearchRemote={(q) => void ws.searchCloudThreads(q)}
        />
      ) : null}

      {layout.analyticsOpen ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <WorkspaceHeader48
            jurisdiction={ws.jurisdiction} isDark={layout.isDark} canvasAvailable={false} canvasVisible={false} filesCount={filesCount}
            onOpenMobileSidebar={() => layout.setMobileDrawerOpen(true)} onChangeJurisdiction={ws.setJurisdictionId}
            onToggleTheme={layout.handleToggleTheme} onToggleCanvas={() => undefined} onOpenFilesPanel={() => layout.setFilesPanelOpen(true)} onNewThread={onNewThread}
          />
          <main id="workspace-main" className="min-h-0 min-w-0 flex-1">
            <ProcessHubView threads={ws.threads} agencyRole={team.role} currentUserId={team.currentUser?.userId} teamMembers={team.members} onOpenProcess={onSelectThread} onArchiveProcess={ws.archiveThread} onNewThread={onNewThread} onClose={() => layout.setAnalyticsOpen(false)} />
          </main>
        </div>
      ) : (
        <main id="workspace-main" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <div
              style={layout.showCanvas && !layout.canvasFullscreen ? ({ '--chat-w': `${layout.chatWidthPct}%` } as React.CSSProperties) : undefined}
              className={`min-h-0 min-w-0 flex-1 flex-col ${layout.showCanvas && !layout.canvasFullscreen ? 'lg:w-[var(--chat-w)] lg:flex-none' : ''} ${layout.canvasFullscreen ? 'hidden' : layout.mobilePane === 'chat' || !layout.showCanvas ? 'flex' : 'hidden lg:flex'}`}
            >
              <WorkspaceHeader48
                jurisdiction={ws.jurisdiction} isDark={layout.isDark} canvasAvailable={hasCanvas} canvasVisible={layout.showCanvas} canvasReadyCount={canvasCtrl.readyAlertCount} filesCount={filesCount}
                clientRef={visibleActiveThread?.clientRef ?? null} onChangeClientRef={visibleActiveThread && !showDemoFallback ? (val) => ws.updateThreadClientRef(visibleActiveThread.id, val) : undefined}
                presencePeers={presencePeers} onOpenMobileSidebar={() => layout.setMobileDrawerOpen(true)} onChangeJurisdiction={ws.setJurisdictionId}
                onToggleTheme={layout.handleToggleTheme} onToggleCanvas={canvasCtrl.toggleFromHeader}
                onOpenFilesPanel={() => layout.setFilesPanelOpen(true)} onNewThread={onNewThread}
              />
              <WorkspaceThreadSlot
                surfaceKey={surfaceKey} eveSessionId={showDemoFallback ? null : (visibleActiveThread?.eveSessionId ?? null)}
                jurisdictionId={ws.jurisdiction.id} countryCode={ws.jurisdiction.countryCode} messages={visibleActiveThread?.messages ?? []}
                skuPrecedents={ws.skuPrecedents} pendingAttachments={ws.pendingAttachments} profile={ws.profile} inlineActions={inlineActions} readOnlyReason={readOnlyReason}
                batchBanner={batchJob.bannerState ? <BatchProgressBanner fileName={batchJob.bannerState.fileName} totalItems={batchJob.bannerState.totalItems} connectionStatus={batchJob.bannerState.connectionStatus} progress={batchJob.bannerState.progress} onDismiss={batchJob.dismissJob} /> : null}
                onTriggerBatchUpload={onTriggerBatch} onAddFiles={(files) => void ws.addFiles(files)} onRemoveAttachment={ws.removeAttachment}
                onConsumeAttachments={ws.consumePendingAttachments} onRunSample={(s) => void sendToAgent(s.description)}
                onRunBatchSample={(b) => void sendToAgent(b.promptText, { attachmentsText: b.documentText, isBatchHint: true })}
                onUpdateProfile={ws.updateProfile}
                onSessionIdDiscovered={handleSessionIdDiscovered}
                onSyncChatMessages={handleSyncChatMessages}
                onRegisterAgentSend={handleRegisterAgentSend} onNotifyWarning={(msg) => ws.pushToast(msg, 'warning')}
              />
            </div>

            {layout.showCanvas ? (
              <WorkspaceCanvasSlot
                components={canvasCtrl.activeComponents} messages={visibleActiveThread?.messages} activeTab={canvasCtrl.activeArtifact?.kind ?? ws.activeTab} jurisdiction={ws.jurisdiction} profile={ws.profile}
                artifacts={threadArtifacts} activeArtifactId={canvasCtrl.activeMessageId ?? ws.selectedCanvasMsgId} canvasArtifacts={canvasCtrl.canvasArtifacts} openTabs={canvasCtrl.openTabs} activeArtifactKey={canvasCtrl.activeArtifact?.key ?? null} unseenArtifactKeys={canvasCtrl.unseenKeys}
                onSelectArtifactTab={canvasCtrl.selectTab} onCloseArtifactTab={canvasCtrl.closeTab} onOpenArtifactFromDrawer={canvasCtrl.openFromApp} canvasFullscreen={layout.canvasFullscreen} mobileVisible={layout.mobilePane === 'canvas'}
                chatWidthPct={layout.chatWidthPct} onStartResize={layout.handleStartResize} onResizeKeyDown={layout.handleResizeKeyDown} onSelectTab={ws.setActiveTab} onApproveDossier={() => ws.approveActiveDossier(team.role)}
                onRequestDossierReview={ws.requestDossierReview} onChangeWorkflowMode={ws.setApprovalWorkflowMode} agencyRole={team.role} teamMembers={team.members} assignedToUserId={visibleActiveThread?.assignedToUserId ?? null} processEvents={visibleActiveThread?.processEvents}
                onReevaluateSpecs={(specs) => void sendToAgent(`Reevaluar dictamen con ficha actualizada: ${specs.map((s) => `${s.key}: ${s.value}`).join('; ')}`)}
                onSaveSku={() => ws.saveSkuFromMessage()} onSaveSignature={(p) => ws.updateProfile({ fullName: p.fullName, brokerLicense: p.brokerLicense, brokerSignatureDataUrl: p.signatureDataUrl })}
                onExportPdf={() => handleExportPdf([...canvasCtrl.activeComponents])} onConfirmBatchItem={ws.confirmBatchItem} onSelectArtifact={ws.setSelectedCanvasMsgId} onToggleFullscreen={() => layout.setCanvasFullscreen((p) => !p)} onCloseCanvas={closeCanvas}
              />
            ) : null}
          </div>
          {layout.showCanvas && !layout.canvasFullscreen ? (
            <WorkspaceMobilePaneTabs activePane={layout.mobilePane} canvasLabel={mobileCanvasLabel} onSelectPane={layout.setMobilePane} />
          ) : null}
        </main>
      )}

      <WorkspaceModalsSlot skuModalOpen={layout.skuModalOpen} filesPanelOpen={layout.filesPanelOpen} settingsModalOpen={layout.settingsModalOpen} skuPrecedents={ws.skuPrecedents} jurisdictionId={ws.jurisdiction.id} jurisdictions={JURISDICTIONS} messages={visibleActiveThread?.messages ?? []} pendingAttachments={ws.pendingAttachments} profile={ws.profile} plan={plan} threads={ws.threads} agencyRole={team.role} team={team} signaturePendingHsCode={signature.pendingHsCode} onSaveSignatureAndSeal={signature.save} onCancelSignature={signature.cancel} onCloseSku={() => layout.setSkuModalOpen(false)} onSaveSku={ws.saveSku} onDeleteSku={ws.deleteSku} onCloseFiles={() => layout.setFilesPanelOpen(false)} onCloseSettings={() => layout.setSettingsModalOpen(false)} onSaveSettings={ws.updateProfile} onClassify={(prompt) => void sendToAgent(prompt)} onClearLocalData={() => void ws.clearLocalData()} onToast={ws.pushToast} />

      <WorkspaceToastBanner toast={ws.toast} />
    </div>
  );
}
