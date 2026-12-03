'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelectedPlanId } from '@/lib/funnel/use-funnel-storage';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import type { UnifiedLiveTask } from './active-task-pool';
import { exportWorkspaceDossierPdf } from './dossier-pdf';
import { computePlanStatus, mergeCloudUsageIntoPlanStatus, resolveWorkspaceReadOnlyReason } from './plan-status';
import { useAgencyTeam } from './use-agency-team';
import { useBatchJob } from './use-batch-job';
import { useCloudUsageState } from './use-cloud-usage';
import { usePendingQueryAutorun } from './use-pending-query-autorun';
import { useProcessPresence } from './use-process-presence';
import { useWorkspaceShellLayout } from './use-split-layout';
import { useWorkspaceCanvasController } from './use-workspace-canvas-controller';
import { useWorkspaceShortcuts } from './use-workspace-shortcuts';
import { useWorkspaceState } from './use-workspace-state';
import { useWorkspaceTaskBridge } from './use-workspace-task-bridge';
import { useWorkspaceThreadActions } from './use-workspace-thread-actions';
import { useWorkspaceUrlSync } from './use-workspace-url-sync';
import {
  deriveWorkspaceShellView,
  EMPTY_WORKSPACE_MESSAGES,
  findDossierComponentsForThread,
  findPendingBatchJobThread,
  hasCompletedBatchMessage,
  resolveVisibleThreads,
  shouldShowInlineBatchBanner,
} from './workspace-shell-helpers';

/** Coordinates workspace state, live Eve/Inngest bridges, split layout, shortcuts, and URL sync. */
export function useWorkspaceShellController() {
  const team = useAgencyTeam();
  const ws = useWorkspaceState({ currentUser: team.currentUser });
  const planId = useSelectedPlanId('pilot');
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const agentSendRef = useRef<((text: string) => void) | null>(null);
  const { usage: cloudUsage, loaded: cloudUsageLoaded } = useCloudUsageState();
  const readOnlyReason = resolveWorkspaceReadOnlyReason(cloudUsage);

  const bridgeRef = useRef<ReturnType<typeof useWorkspaceTaskBridge> | null>(null);
  const onSelectThreadRef = useRef<(id: string) => void>(() => {});

  const batchJob = useBatchJob({
    jurisdiction: ws.jurisdiction,
    deepMode: ws.profile.detailLevel === 'exhaustive',
    approvalWorkflowMode: ws.profile.approvalWorkflowMode,
    activeThreadId: ws.activeThreadId,
    onBatchCompleted: (msg, targetThreadId) => {
      const id = ws.ingestExternalMessage(msg, targetThreadId);
      bridgeRef.current?.bindSlotThread(bridgeRef.current.activeSlotKey, id);
      if (targetThreadId && targetThreadId !== ws.activeThreadId) {
        ws.pushToast('Lote listo en otra conversación.', 'success', {
          actionLabel: 'Abrir',
          onAction: () => onSelectThreadRef.current(targetThreadId),
          durationMs: 6000,
        });
      }
    },
    pushToast: ws.pushToast,
  });

  const resolvedThreads = useMemo(
    () => resolveVisibleThreads(ws.threads, ws.activeThread, readOnlyReason),
    [readOnlyReason, ws.activeThread, ws.threads],
  );

  const activeThreadIdForHooks = resolvedThreads.visibleActiveThread?.id ?? null;
  const presencePeers = useProcessPresence({ threadId: activeThreadIdForHooks, currentUser: team.currentUser });
  const taskBridge = useWorkspaceTaskBridge({
    threads: ws.threads, visibleThreads: resolvedThreads.visibleThreads, activeThreadId: activeThreadIdForHooks,
    analyticsOpen, showDemoFallback: resolvedThreads.showDemoFallback, batchBanner: batchJob.bannerState, batchBanners: batchJob.bannerStates,
    bindEveSessionId: ws.bindEveSessionId, syncChatMessages: ws.syncChatMessages,
    onBatchQueued: (threadId, slotKey, job) => {
      if (hasCompletedBatchMessage(ws.threads, job.filingId)) return;
      const resolvedThreadId = threadId ?? ws.activeThreadId ?? `thread-eve-${slotKey}`;
      bridgeRef.current?.bindSlotThread(slotKey, resolvedThreadId);
      ws.attachThreadBatchJob(resolvedThreadId, { filingId: job.filingId, fileName: job.fileName, totalItems: job.totalItems, status: 'In progress' });
      batchJob.attachBatchJob({ ...job, threadId: resolvedThreadId });
    },
    onJumpToThread: (id) => onSelectThreadRef.current(id),
    pushToast: ws.pushToast,
  });

  const derivedView = deriveWorkspaceShellView({
    demoThread: resolvedThreads.demoThread,
    showDemoFallback: resolvedThreads.showDemoFallback,
    visibleActiveThread: resolvedThreads.visibleActiveThread,
    canvasComponents: ws.canvasComponents,
    pendingAttachmentsCount: ws.pendingAttachments.length,
    pendingArtifacts: taskBridge.pendingArtifacts,
  });
  const view = { ...resolvedThreads, ...derivedView };

  const attachBatchJob = batchJob.attachBatchJob;
  const activeBatchFilingId = batchJob.activeJob?.filingId ?? null;
  useEffect(() => {
    if (activeBatchFilingId) return;
    const pendingThread = findPendingBatchJobThread(ws.threads);
    if (pendingThread?.activeBatchJob) attachBatchJob({ ...pendingThread.activeBatchJob, threadId: pendingThread.id });
  }, [activeBatchFilingId, attachBatchJob, ws.threads]);

  const threadsById = useMemo(() => new Map(view.visibleThreads.map((t) => [t.id, t])), [view.visibleThreads]);
  const layout = useWorkspaceShellLayout({
    activeThreadId: view.visibleActiveThread?.id ?? ws.activeThreadId,
    hasCanvas: view.hasCanvas,
    autoOpenCanvas: ws.profile.autoOpenCanvas,
    themePreference: ws.profile.themePreference,
    onSaveTheme: (themePreference) => ws.updateProfile({ themePreference }),
  });
  useEffect(() => { setAnalyticsOpen(layout.analyticsOpen); }, [layout.analyticsOpen]);

  const plan = useMemo(
    () => mergeCloudUsageIntoPlanStatus(computePlanStatus(ws.threads, planId), cloudUsage), [ws.threads, planId, cloudUsage],
  );
  const handleExportPdf = (targetComponents = view.visibleCanvasComponents) =>
    exportWorkspaceDossierPdf(targetComponents, ws.profile, ws.pushToast);

  const closeCanvas = useCallback(() => {
    layout.setCanvasFullscreen(false);
    layout.setMobilePane('chat');
    if (typeof window === 'undefined' || window.innerWidth >= 1024) layout.setCanvasDismissed(true);
  }, [layout]);

  const canvasCtrl = useWorkspaceCanvasController({
    threadId: view.visibleActiveThread?.id ?? null,
    messages: view.visibleActiveThread?.messages ?? EMPTY_WORKSPACE_MESSAGES,
    pendingArtifacts: taskBridge.pendingArtifacts,
    fallbackComponents: view.visibleCanvasComponents,
    canvasVisible: layout.showCanvas,
    autoOpenCanvas: ws.profile.autoOpenCanvas,
    onOpenCanvas: () => { layout.setCanvasDismissed(false); layout.setMobilePane('canvas'); },
    onCloseCanvas: closeCanvas,
    setSelectedCanvasMsgId: ws.setSelectedCanvasMsgId,
    setActiveTab: ws.setActiveTab,
    pushToast: ws.pushToast,
  });

  const sendToAgent = async (prompt: string, opts?: { attachmentsText?: string; isBatchHint?: boolean }) => {
    if (readOnlyReason) { ws.pushToast(readOnlyReason, 'info'); return; }
    if (agentSendRef.current) { agentSendRef.current(opts?.attachmentsText ? `${prompt}\n\n${opts.attachmentsText}` : prompt); return; }
    ws.pushToast('El agente se está inicializando; intenta en un momento.', 'info');
  };

  usePendingQueryAutorun({ cloudMode: isCloudModeEnabled(), usageLoaded: cloudUsageLoaded, readOnlyReason, onRunQuery: (q) => void sendToAgent(q) });

  const { inlineActions, signature } = useWorkspaceThreadActions({
    ws, role: team.role, activeMessages: view.visibleActiveThread?.messages ?? [],
    readOnlyReason: view.showDemoFallback ? (readOnlyReason ?? null) : null,
    clientRef: view.visibleActiveThread?.clientRef ?? null,
    onChangeClientRef: view.visibleActiveThread && !view.showDemoFallback ? (val) => ws.updateThreadClientRef(view.visibleActiveThread!.id, val) : undefined,
    showCanvasFor: canvasCtrl.showCanvasFor,
    sendToAgent: (prompt) => void sendToAgent(prompt),
    handleExportPdf: (comps) => handleExportPdf([...(comps ?? canvasCtrl.activeComponents)]),
  });

  const goToChat = () => { layout.setAnalyticsOpen(false); layout.setMobilePane('chat'); };
  const focusComposer = () => {
    goToChat();
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-active-thread-slot="true"] textarea[aria-label="Consulta arancelaria o descripción de mercancía"]')?.focus());
  };
  const onNewThread = () => { taskBridge.activateNewThread(); ws.startNewThread(); focusComposer(); };
  const onSelectThread = (id: string) => {
    const t = ws.threads.find((x) => x.id === id);
    taskBridge.activateThread(id, t?.eveSessionId ?? null, t?.title);
    void ws.selectThread(id);
    goToChat();
  };
  useEffect(() => { bridgeRef.current = taskBridge; onSelectThreadRef.current = onSelectThread; });

  const handleSelectBackgroundTask = (task: UnifiedLiveTask) => {
    if (task.threadId) onSelectThread(task.threadId);
    else if (task.slotKey) { taskBridge.activateSlot(task.slotKey); goToChat(); }
  };

  useWorkspaceUrlSync({
    activeThreadId: view.visibleActiveThread?.id ?? ws.activeThreadId, activeTab: ws.activeTab,
    analyticsOpen: layout.analyticsOpen, hasCanvas: layout.showCanvas,
    onHydrateThread: ws.setActiveThreadId, onHydrateTab: ws.setActiveTab, onHydrateAnalytics: layout.setAnalyticsOpen,
  });
  useWorkspaceShortcuts({
    canvasOpen: layout.showCanvas,
    hasOpenModal: layout.skuModalOpen || layout.settingsModalOpen || layout.filesPanelOpen,
    onFocusComposer: focusComposer, onNewThread, onCloseCanvas: closeCanvas,
  });

  const handleRegisterAgentSend = useCallback((fn: ((text: string) => void) | null) => { agentSendRef.current = fn; }, []);
  const handleExportProcessPdf = (id: string) => {
    const comps = findDossierComponentsForThread(ws.threads, id);
    if (comps) handleExportPdf(comps);
  };

  return {
    team, ws, layout, batchJob, taskBridge, canvasCtrl, inlineActions, signature, plan, readOnlyReason,
    presencePeers, threadsById, ...view,
    showInlineBatchBanner: shouldShowInlineBatchBanner(batchJob.bannerState, view.visibleActiveThread?.id),
    sendToAgent, handleExportPdf, handleExportProcessPdf, closeCanvas, onNewThread, onSelectThread,
    handleSelectBackgroundTask, handleRegisterAgentSend,
  };
}
