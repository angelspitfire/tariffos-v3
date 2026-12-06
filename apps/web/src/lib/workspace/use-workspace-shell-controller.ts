'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelectedPlanId } from '@/lib/funnel/use-funnel-storage';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import type { UnifiedLiveTask } from './active-task-pool';
import { exportWorkspaceDossierPdf } from './dossier-pdf';
import { computePlanStatus, mergeCloudUsageIntoPlanStatus, resolveWorkspaceReadOnlyReason } from './plan-status';
import { useAgencyTeam } from './use-agency-team';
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
  resolveThreadConsignee,
  resolveVisibleThreads,
  shouldShowInlineBatchBanner,
} from './workspace-shell-helpers';

/** Coordinates workspace session state, live Eve/Inngest bridges, Canvas tabs, layout, shortcuts, and URL sync. */
export function useWorkspaceShellController() {
  const team = useAgencyTeam();
  const ws = useWorkspaceState({ currentUser: team.currentUser });
  const planId = useSelectedPlanId('pilot');
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const agentSendRef = useRef<((text: string) => void) | null>(null);
  const { usage: cloudUsage, loaded: cloudUsageLoaded } = useCloudUsageState();
  const readOnlyReason = resolveWorkspaceReadOnlyReason(cloudUsage);

  const resolvedThreads = useMemo(
    () => resolveVisibleThreads(ws.threads, ws.activeThread, readOnlyReason),
    [readOnlyReason, ws.activeThread, ws.threads],
  );
  const activeThreadIdForHooks = resolvedThreads.visibleActiveThread?.id ?? null;
  const presencePeers = useProcessPresence({ threadId: activeThreadIdForHooks, currentUser: team.currentUser });

  const goToChat = useCallback(() => {
    setAnalyticsOpen(false);
    window.dispatchEvent(new CustomEvent('tariffos:go-to-chat'));
  }, []);

  const taskBridge = useWorkspaceTaskBridge({
    threads: ws.threads,
    visibleThreads: resolvedThreads.visibleThreads,
    activeThreadId: activeThreadIdForHooks,
    analyticsOpen,
    showDemoFallback: resolvedThreads.showDemoFallback,
    jurisdiction: ws.jurisdiction,
    deepMode: ws.profile.detailLevel === 'exhaustive',
    approvalWorkflowMode: ws.profile.approvalWorkflowMode,
    bindEveSessionId: ws.bindEveSessionId,
    attachThreadBatchJob: ws.attachThreadBatchJob,
    ingestExternalMessage: ws.ingestExternalMessage,
    syncChatMessages: ws.syncChatMessages,
    selectThread: ws.selectThread,
    onGoToChat: goToChat,
    pushToast: ws.pushToast,
  });

  const view = {
    ...resolvedThreads,
    ...deriveWorkspaceShellView({
      demoThread: resolvedThreads.demoThread,
      showDemoFallback: resolvedThreads.showDemoFallback,
      visibleActiveThread: resolvedThreads.visibleActiveThread,
      pendingAttachmentsCount: ws.pendingAttachments.length,
      pendingArtifacts: taskBridge.pendingArtifacts,
    }),
  };

  const activeThreadKey = view.visibleActiveThread?.id ?? ws.activeThreadId ?? null;
  const [forcedCanvasThreadId, setForcedCanvasThreadId] = useState<string | null>(null);
  const isForcedCanvas = forcedCanvasThreadId !== null && forcedCanvasThreadId === activeThreadKey;
  const threadsById = useMemo(() => new Map(view.visibleThreads.map((t) => [t.id, t])), [view.visibleThreads]);
  const layout = useWorkspaceShellLayout({
    activeThreadId: activeThreadKey,
    hasCanvas: view.hasCanvas || isForcedCanvas,
    forceOpenCanvas: isForcedCanvas,
    isBatchCanvas: view.mobileCanvasLabel === 'Lote',
    autoOpenCanvas: ws.profile.autoOpenCanvas,
    themePreference: ws.profile.themePreference,
    profileHydrated: ws.profileHydrated,
    onSaveTheme: (themePreference) => ws.updateProfile({ themePreference }),
  });

  useEffect(() => { setAnalyticsOpen(layout.analyticsOpen); }, [layout.analyticsOpen]);
  useEffect(() => {
    const syncGoToChat = () => { layout.setAnalyticsOpen(false); layout.setMobilePane('chat'); };
    window.addEventListener('tariffos:go-to-chat', syncGoToChat);
    return () => window.removeEventListener('tariffos:go-to-chat', syncGoToChat);
  }, [layout]);

  const plan = useMemo(
    () => mergeCloudUsageIntoPlanStatus(computePlanStatus(ws.threads, planId), cloudUsage), [ws.threads, planId, cloudUsage],
  );
  const handleExportPdf = (targetComponents = view.visibleCanvasComponents) =>
    exportWorkspaceDossierPdf(targetComponents, ws.profile, ws.pushToast);

  const closeCanvas = useCallback(() => {
    setForcedCanvasThreadId(null);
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
    onOpenCanvas: () => {
      setForcedCanvasThreadId(activeThreadKey);
      layout.setCanvasDismissed(false);
      layout.setMobilePane('canvas');
    },
    onCloseCanvas: closeCanvas,
    pushToast: ws.pushToast,
  });

  const sendToAgent = async (prompt: string, opts?: { attachmentsText?: string; isBatchHint?: boolean }) => {
    if (readOnlyReason) { ws.pushToast(readOnlyReason, 'info'); return; }
    if (agentSendRef.current) { agentSendRef.current(opts?.attachmentsText ? `${prompt}\n\n${opts.attachmentsText}` : prompt); return; }
    ws.pushToast('El agente se está inicializando; intenta en un momento.', 'info');
  };

  usePendingQueryAutorun({ cloudMode: isCloudModeEnabled(), usageLoaded: cloudUsageLoaded, readOnlyReason, onRunQuery: (q) => void sendToAgent(q) });

  const autoClientAppliedRef = useRef(new Set<string>());
  const { updateThreadClientRef } = ws;
  useEffect(() => {
    const thread = view.visibleActiveThread;
    if (!thread || thread.clientRef || view.showDemoFallback) return;
    if (autoClientAppliedRef.current.has(thread.id)) return;
    const consignee = resolveThreadConsignee(thread, canvasCtrl.activeComponents);
    if (!consignee) return;
    autoClientAppliedRef.current.add(thread.id);
    updateThreadClientRef(thread.id, consignee);
  }, [view.visibleActiveThread, view.showDemoFallback, canvasCtrl.activeComponents, updateThreadClientRef]);

  const { inlineActions, signature } = useWorkspaceThreadActions({
    ws, role: team.role, activeMessages: view.visibleActiveThread?.messages ?? [],
    readOnlyReason: view.showDemoFallback ? (readOnlyReason ?? null) : null,
    isTrialPlan: plan.isTrial && !plan.isUnlimited,
    clientRef: view.visibleActiveThread?.clientRef ?? null,
    onChangeClientRef: view.visibleActiveThread && !view.showDemoFallback ? (val) => ws.updateThreadClientRef(view.visibleActiveThread!.id, val) : undefined,
    showCanvasFor: canvasCtrl.showCanvasFor,
    sendToAgent: (prompt) => void sendToAgent(prompt),
    handleExportPdf: (comps) => handleExportPdf([...(comps ?? canvasCtrl.activeComponents)]),
  });

  const focusComposer = () => {
    layout.setAnalyticsOpen(false);
    layout.setMobilePane('chat');
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-active-thread-slot="true"] textarea[aria-label="Consulta arancelaria o descripción de mercancía"]')?.focus());
  };
  const onNewThread = () => { taskBridge.activateNewThread(); ws.startNewThread(); focusComposer(); };
  const onSelectThread = taskBridge.selectThreadAndGo;

  const handleSelectBackgroundTask = (task: UnifiedLiveTask) => {
    if (task.threadId) onSelectThread(task.threadId);
    else if (task.slotKey) { taskBridge.activateSlot(task.slotKey); layout.setAnalyticsOpen(false); layout.setMobilePane('chat'); }
  };

  useWorkspaceUrlSync({
    activeThreadId: view.visibleActiveThread?.id ?? ws.activeThreadId, activeTab: canvasCtrl.activeTab,
    analyticsOpen: layout.analyticsOpen, hasCanvas: layout.showCanvas,
    onHydrateThread: ws.setActiveThreadId, onHydrateTab: canvasCtrl.selectKind, onHydrateAnalytics: layout.setAnalyticsOpen,
  });
  useWorkspaceShortcuts({
    canvasOpen: layout.showCanvas, hasOpenModal: layout.skuModalOpen || layout.settingsModalOpen || layout.filesPanelOpen,
    onFocusComposer: focusComposer, onNewThread, onCloseCanvas: closeCanvas,
    onToggleSidebar: () => layout.setSidebarOpen((p) => !p), onToggleMobileDrawer: () => layout.setMobileDrawerOpen((p) => !p),
  });

  const handleRegisterAgentSend = useCallback((fn: ((text: string) => void) | null) => { agentSendRef.current = fn; }, []);
  const handleExportProcessPdf = (id: string) => {
    const comps = findDossierComponentsForThread(ws.threads, id);
    if (comps) handleExportPdf(comps);
  };

  return {
    team, ws, layout, batchJob: taskBridge.batchJob, taskBridge, canvasCtrl, inlineActions, signature, plan, readOnlyReason,
    presencePeers, threadsById, ...view,
    showInlineBatchBanner: shouldShowInlineBatchBanner(taskBridge.batchJob.bannerState, view.visibleActiveThread?.id),
    sendToAgent, handleExportPdf, handleExportProcessPdf, closeCanvas, onNewThread, onSelectThread,
    handleSelectBackgroundTask, handleRegisterAgentSend,
  };
}
