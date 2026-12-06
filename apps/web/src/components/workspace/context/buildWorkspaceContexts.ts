'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { TRIAL_SEAL_BLOCKED_REASON } from '@/lib/workspace/plan-status';
import type { WorkspaceOverlayContextValue } from './WorkspaceOverlayContext';
import type { WorkspaceSessionContextValue } from './WorkspaceSessionContext';
import type { WorkspaceShellController } from './useCanvasActionsContextValue';

export { useCanvasActionsContextValue, type WorkspaceShellController } from './useCanvasActionsContextValue';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function useWorkspaceOverlayContextValue(
  ctrl: WorkspaceShellController,
): WorkspaceOverlayContextValue {
  const { skuModalOpen, filesPanelOpen, settingsModalOpen } = ctrl.layout;
  const signaturePendingHsCode = ctrl.signature.pendingHsCode;
  return useMemo(
    () => ({ skuModalOpen, filesPanelOpen, settingsModalOpen, signaturePendingHsCode }),
    [skuModalOpen, filesPanelOpen, settingsModalOpen, signaturePendingHsCode],
  );
}

export function useWorkspaceSessionContextValue(
  ctrl: WorkspaceShellController,
): WorkspaceSessionContextValue {
  const ctrlRef = useRef(ctrl);
  useIsomorphicLayoutEffect(() => {
    ctrlRef.current = ctrl;
  });

  const stableHandlers = useMemo(
    () => ({
      setSidebarOpen: (u: (prev: boolean) => boolean) => ctrlRef.current.layout.setSidebarOpen(u),
      setMobileDrawerOpen: (o: boolean) => ctrlRef.current.layout.setMobileDrawerOpen(o),
      setAnalyticsOpen: (o: boolean | ((prev: boolean) => boolean)) => ctrlRef.current.layout.setAnalyticsOpen(o),
      setSkuModalOpen: (o: boolean) => ctrlRef.current.layout.setSkuModalOpen(o),
      setFilesPanelOpen: (o: boolean) => ctrlRef.current.layout.setFilesPanelOpen(o),
      setSettingsModalOpen: (o: boolean) => ctrlRef.current.layout.setSettingsModalOpen(o),
      onToggleTheme: () => ctrlRef.current.layout.handleToggleTheme(),
      onChangeJurisdiction: (id: string) => ctrlRef.current.ws.setJurisdictionId(id),
      onChangeApprovalMode: (m: Parameters<WorkspaceSessionContextValue['onChangeApprovalMode']>[0]) =>
        ctrlRef.current.ws.setApprovalWorkflowMode(m),
      onUpdateProfile: (p: Parameters<WorkspaceSessionContextValue['onUpdateProfile']>[0]) =>
        ctrlRef.current.ws.updateProfile(p),
      onNewThread: () => ctrlRef.current.onNewThread(),
      onSelectThread: (id: string) => ctrlRef.current.onSelectThread(id),
      onDeleteThread: (id: string) => {
        ctrlRef.current.taskBridge.removeSlotForThread(id);
        ctrlRef.current.ws.deleteThread(id);
      },
      onSearchRemote: (q: string) => void ctrlRef.current.ws.searchCloudThreads(q),
      onSelectBackgroundTask: (t: Parameters<WorkspaceSessionContextValue['onSelectBackgroundTask']>[0]) =>
        ctrlRef.current.handleSelectBackgroundTask(t),
      onAssignProcess: (id: string, assignedToUserId: string | null, targetName?: string) =>
        ctrlRef.current.ws.assignThreadReviewer(id, assignedToUserId, undefined, targetName),
      onMoveStatus: (id: string, status: Parameters<NonNullable<WorkspaceSessionContextValue['onMoveStatus']>>[1]) => {
        const currentPlan = ctrlRef.current.plan;
        if (status === 'approved' && currentPlan.isTrial && !currentPlan.isUnlimited) {
          ctrlRef.current.ws.pushToast(TRIAL_SEAL_BLOCKED_REASON, 'info');
          return;
        }
        ctrlRef.current.ws.changeThreadStatus(id, status);
      },
      onRestoreProcess: (id: string) => ctrlRef.current.ws.unarchiveThread(id),
      onQuickSealProcess: (id: string) => {
        const currentPlan = ctrlRef.current.plan;
        if (currentPlan.isTrial && !currentPlan.isUnlimited) {
          ctrlRef.current.ws.pushToast(TRIAL_SEAL_BLOCKED_REASON, 'info');
          return;
        }
        ctrlRef.current.ws.approveThreadById(id, ctrlRef.current.team.role);
      },
      onExportProcessPdf: (id: string) => ctrlRef.current.handleExportProcessPdf(id),
      onArchiveProcess: (id: string) => ctrlRef.current.ws.archiveThread(id),
      onUpdateThreadClientRef: (id: string, val: string | null) => ctrlRef.current.ws.updateThreadClientRef(id, val),
      onAddFiles: (files: FileList) => void ctrlRef.current.ws.addFiles(files),
      onRemoveAttachment: (id: string) => ctrlRef.current.ws.removeAttachment(id),
      onConsumeAttachments: () => ctrlRef.current.ws.consumePendingAttachments(),
      onRunSample: (s: Parameters<WorkspaceSessionContextValue['onRunSample']>[0]) =>
        void ctrlRef.current.sendToAgent(s.description),
      onRunBatchSample: (b: Parameters<WorkspaceSessionContextValue['onRunBatchSample']>[0]) =>
        void ctrlRef.current.sendToAgent(b.promptText, { attachmentsText: b.documentText, isBatchHint: true }),
      onSessionIdDiscovered: (slotKey: string, sessionId: string) =>
        ctrlRef.current.taskBridge.handleSessionIdDiscovered(slotKey, sessionId),
      onSyncChatMessages: (
        slotKey: string,
        messages: Parameters<WorkspaceSessionContextValue['onSyncChatMessages']>[1],
        latestCanvasMsgId: string | null,
      ) => ctrlRef.current.taskBridge.handleSyncChatMessages(slotKey, messages, latestCanvasMsgId),
      onRuntimeStatus: (
        slotKey: string,
        report: Parameters<WorkspaceSessionContextValue['onRuntimeStatus']>[1],
      ) => ctrlRef.current.taskBridge.reportSlotStatus(slotKey, report),
      onRegisterAgentSend: (fn: ((text: string) => void) | null) => ctrlRef.current.handleRegisterAgentSend(fn),
      onDismissBatchBanner: () => ctrlRef.current.batchJob.dismissJob(),
      onClassifyPrompt: (prompt: string) => void ctrlRef.current.sendToAgent(prompt),
      onSaveSku: (p: Parameters<WorkspaceSessionContextValue['onSaveSku']>[0]) => ctrlRef.current.ws.saveSku(p),
      onDeleteSku: (id: string) => ctrlRef.current.ws.deleteSku(id),
      onClearLocalData: () => void ctrlRef.current.ws.clearLocalData(),
      onSaveSignatureAndSeal: (p: Parameters<WorkspaceSessionContextValue['onSaveSignatureAndSeal']>[0]) =>
        ctrlRef.current.signature.save(p),
      onCancelSignature: () => ctrlRef.current.signature.cancel(),
      onToast: (title: string, variant?: Parameters<WorkspaceSessionContextValue['onToast']>[1]) =>
        ctrlRef.current.ws.pushToast(title, variant),
    }),
    [],
  );

  const { team, ws, layout, batchJob, taskBridge, inlineActions, plan, readOnlyReason, presencePeers, threadsById, demoThread, showDemoFallback, visibleThreads, visibleActiveThread, filesCount, showInlineBatchBanner } = ctrl;

  return useMemo(
    () => ({
      threads: ws.threads,
      visibleThreads,
      threadsById,
      visibleActiveThread,
      demoThread,
      showDemoFallback,
      threadsLoading: ws.threadsLoading,
      activeThreadId: ws.activeThreadId,
      jurisdiction: ws.jurisdiction,
      profile: ws.profile,
      plan,
      agencyRole: team.role,
      team,
      skuPrecedents: ws.skuPrecedents,
      pendingAttachments: ws.pendingAttachments,
      slots: taskBridge.slots,
      activeSlotKey: taskBridge.activeSlotKey,
      liveTaskByThreadId: taskBridge.liveTaskByThreadId,
      backgroundTasks: taskBridge.backgroundTasks,
      presencePeers,
      readOnlyReason,
      inlineActions,
      batchBanner: batchJob.bannerState,
      showInlineBatchBanner,
      isDark: layout.isDark,
      sidebarOpen: layout.sidebarOpen,
      mobileDrawerOpen: layout.mobileDrawerOpen,
      analyticsOpen: layout.analyticsOpen,
      filesCount,
      ...stableHandlers,
    }),
    [
      ws.threads, visibleThreads, threadsById, visibleActiveThread, demoThread, showDemoFallback,
      ws.threadsLoading, ws.activeThreadId, ws.jurisdiction, ws.profile, plan, team,
      ws.skuPrecedents, ws.pendingAttachments, taskBridge.slots, taskBridge.activeSlotKey,
      taskBridge.liveTaskByThreadId, taskBridge.backgroundTasks, presencePeers, readOnlyReason,
      inlineActions, batchJob.bannerState, showInlineBatchBanner, layout.isDark, layout.sidebarOpen,
      layout.mobileDrawerOpen, layout.analyticsOpen, filesCount, stableHandlers,
    ],
  );
}
