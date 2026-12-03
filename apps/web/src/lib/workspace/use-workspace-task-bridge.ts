'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { ApprovalWorkflowMode, JurisdictionConfig } from '@tariffos/shared-types';
import { buildUnifiedLiveTasks, type QueuedBatchRef, type UnifiedLiveTask } from './active-task-pool';
import { mergePendingCanvasArtifacts } from './canvas-streaming';
import type { ActiveThreadBatchJob, WorkspaceMessage, WorkspaceThread, WorkspaceToast } from './types';
import { useActiveTaskPool } from './use-active-task-pool';
import { useBatchJob } from './use-batch-job';
import { findPendingBatchJobThread, hasCompletedBatchMessage } from './workspace-shell-helpers';

interface UseWorkspaceTaskBridgeParams {
  threads: readonly WorkspaceThread[];
  visibleThreads: readonly WorkspaceThread[];
  activeThreadId: string | null;
  analyticsOpen: boolean;
  showDemoFallback: boolean;
  jurisdiction: JurisdictionConfig;
  deepMode: boolean;
  approvalWorkflowMode?: ApprovalWorkflowMode;
  bindEveSessionId: (sessionId: string, explicitThreadId?: string) => string;
  attachThreadBatchJob: (threadId: string, job: ActiveThreadBatchJob) => string;
  ingestExternalMessage: (msg: WorkspaceMessage, targetThreadId?: string | null) => string;
  syncChatMessages: (synced: readonly WorkspaceMessage[], latestCanvasMsgId: string | null, explicitThreadId?: string) => string;
  selectThread: (id: string) => Promise<void> | void;
  onGoToChat: () => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant'], action?: { actionLabel: string; onAction: () => void; durationMs?: number }) => void;
}

/** Coordinates active/background Eve task slots, Inngest batch tracking, F5 recovery, and completion toasts. */
export function useWorkspaceTaskBridge({
  threads, visibleThreads, activeThreadId, analyticsOpen, showDemoFallback,
  jurisdiction, deepMode, approvalWorkflowMode,
  bindEveSessionId, attachThreadBatchJob, ingestExternalMessage, syncChatMessages, selectThread, onGoToChat, pushToast,
}: UseWorkspaceTaskBridgeParams) {
  const onBatchQueuedRef = useRef<(threadId: string | null, slotKey: string, job: QueuedBatchRef) => void>(() => {});
  const onSelectThreadRef = useRef<(id: string) => void>(() => {});

  const taskPool = useActiveTaskPool({
    onBackgroundTaskCompleted: (slot, report) => {
      const title = (slot.threadId ? threads.find((t) => t.id === slot.threadId)?.title : undefined) ?? slot.title;
      const shortTitle = title.length > 32 ? `${title.slice(0, 31)}…` : title;
      const label = report.hasFinishedCanvas ? `Dictamen listo en «${shortTitle}»` : `Tarea completada: «${shortTitle}»`;
      pushToast(label, 'success', slot.threadId ? { actionLabel: 'Abrir', onAction: () => onSelectThreadRef.current(slot.threadId!), durationMs: 6000 } : undefined);
    },
    onBatchQueued: (slot, job) => onBatchQueuedRef.current(slot.threadId ?? null, slot.slotKey, job),
  });

  const { activateNewThread, activateThread, bindSlotThread, resolveSlotThreadId, activeSlotKey } = taskPool;

  const selectThreadAndGo = useCallback((id: string) => {
    const t = threads.find((x) => x.id === id);
    activateThread(id, t?.eveSessionId ?? null, t?.title);
    void selectThread(id);
    onGoToChat();
  }, [activateThread, onGoToChat, selectThread, threads]);

  const batchJob = useBatchJob({
    jurisdiction,
    deepMode,
    approvalWorkflowMode,
    activeThreadId,
    onBatchCompleted: (msg, targetThreadId) => {
      const id = ingestExternalMessage(msg, targetThreadId);
      bindSlotThread(activeSlotKey, id);
      if (targetThreadId && targetThreadId !== activeThreadId) {
        pushToast('Lote listo en otra conversación.', 'success', {
          actionLabel: 'Abrir',
          onAction: () => selectThreadAndGo(targetThreadId),
          durationMs: 6000,
        });
      }
    },
    pushToast,
  });

  useEffect(() => {
    onSelectThreadRef.current = selectThreadAndGo;
    onBatchQueuedRef.current = (threadId, slotKey, job) => {
      if (hasCompletedBatchMessage(threads, job.filingId)) return;
      const resolvedThreadId = threadId ?? activeThreadId ?? `thread-eve-${slotKey}`;
      bindSlotThread(slotKey, resolvedThreadId);
      attachThreadBatchJob(resolvedThreadId, { filingId: job.filingId, fileName: job.fileName, totalItems: job.totalItems, status: 'In progress' });
      batchJob.attachBatchJob({ ...job, threadId: resolvedThreadId });
    };
  });

  useEffect(() => {
    if (batchJob.activeJob?.filingId) return;
    const pendingThread = findPendingBatchJobThread(threads);
    if (pendingThread?.activeBatchJob) batchJob.attachBatchJob({ ...pendingThread.activeBatchJob, threadId: pendingThread.id });
  }, [batchJob, threads]);

  const activeSlotThreadId = taskPool.slots.find((s) => s.slotKey === activeSlotKey)?.threadId ?? null;
  useEffect(() => {
    const targetId = showDemoFallback ? null : activeThreadId;
    if (targetId === activeSlotThreadId) return;
    if (targetId) {
      const match = threads.find((t) => t.id === targetId);
      activateThread(targetId, match?.eveSessionId ?? null, match?.title);
    } else activateNewThread();
  }, [activateNewThread, activateThread, activeSlotThreadId, activeThreadId, showDemoFallback, threads]);

  const liveTasks = useMemo(
    () => buildUnifiedLiveTasks(taskPool.slots, visibleThreads, batchJob.bannerStates ?? batchJob.bannerState, activeThreadId),
    [activeThreadId, batchJob.bannerState, batchJob.bannerStates, taskPool.slots, visibleThreads],
  );
  const liveTaskByThreadId = useMemo(() => {
    const map = new Map<string, UnifiedLiveTask>();
    for (const t of liveTasks) if (t.threadId && !map.has(t.threadId)) map.set(t.threadId, t);
    return map;
  }, [liveTasks]);
  const backgroundTasks = useMemo(
    () => liveTasks.filter((t) => analyticsOpen || (t.kind === 'eve' ? t.slotKey !== activeSlotKey : Boolean(t.threadId && t.threadId !== activeThreadId))),
    [activeSlotKey, activeThreadId, analyticsOpen, liveTasks],
  );
  const activeBatchBanner = batchJob.bannerState && (!batchJob.bannerState.threadId || batchJob.bannerState.threadId === activeThreadId) ? batchJob.bannerState : null;
  const pendingArtifacts = useMemo(() => mergePendingCanvasArtifacts(taskPool.activePendingArtifacts, activeBatchBanner), [activeBatchBanner, taskPool.activePendingArtifacts]);

  const handleSessionIdDiscovered = useCallback((slotKey: string, sid: string) => {
    const explicit = resolveSlotThreadId(slotKey) ?? (slotKey === activeSlotKey ? undefined : `thread-eve-${slotKey}`);
    bindSlotThread(slotKey, bindEveSessionId(sid, explicit), sid);
  }, [activeSlotKey, bindEveSessionId, bindSlotThread, resolveSlotThreadId]);

  const handleSyncChatMessages = useCallback((slotKey: string, msgs: WorkspaceMessage[], latestId: string | null) => {
    const explicit = resolveSlotThreadId(slotKey) ?? (slotKey === activeSlotKey ? undefined : `thread-eve-${slotKey}`);
    bindSlotThread(slotKey, syncChatMessages(msgs, latestId, explicit));
  }, [activeSlotKey, bindSlotThread, resolveSlotThreadId, syncChatMessages]);

  return {
    batchJob,
    slots: taskPool.slots,
    activeSlotKey,
    pendingArtifacts,
    liveTaskByThreadId,
    backgroundTasks,
    activateNewThread,
    activateThread,
    activateSlot: taskPool.activateSlot,
    bindSlotThread,
    reportSlotStatus: taskPool.reportSlotStatus,
    removeSlotForThread: taskPool.removeSlotForThread,
    handleSessionIdDiscovered,
    handleSyncChatMessages,
    selectThreadAndGo,
  };
}
