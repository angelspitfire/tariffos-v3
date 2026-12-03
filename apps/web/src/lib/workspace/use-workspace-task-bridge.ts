'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { buildUnifiedLiveTasks, type QueuedBatchRef, type UnifiedLiveTask } from './active-task-pool';
import { mergePendingCanvasArtifacts } from './canvas-streaming';
import type { WorkspaceMessage, WorkspaceThread, WorkspaceToast } from './types';
import { useActiveTaskPool } from './use-active-task-pool';
import type { BatchBannerState } from './use-batch-job';

interface UseWorkspaceTaskBridgeParams {
  threads: readonly WorkspaceThread[];
  visibleThreads: readonly WorkspaceThread[];
  activeThreadId: string | null;
  analyticsOpen: boolean;
  showDemoFallback: boolean;
  batchBanner: BatchBannerState | null;
  batchBanners?: readonly BatchBannerState[];
  bindEveSessionId: (sessionId: string, explicitThreadId?: string) => string;
  syncChatMessages: (synced: readonly WorkspaceMessage[], latestCanvasMsgId: string | null, explicitThreadId?: string) => string;
  onJumpToThread: (id: string) => void;
  onBatchQueued?: (threadId: string | null, slotKey: string, job: QueuedBatchRef) => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant'], action?: { actionLabel: string; onAction: () => void; durationMs?: number }) => void;
}

/** Coordinates active & background Eve task slots, unified live indicators, and completion toasts. */
export function useWorkspaceTaskBridge({
  threads, visibleThreads, activeThreadId, analyticsOpen, showDemoFallback, batchBanner, batchBanners,
  bindEveSessionId, syncChatMessages, onJumpToThread, onBatchQueued, pushToast,
}: UseWorkspaceTaskBridgeParams) {
  const jumpRef = useRef(onJumpToThread);
  const queuedRef = useRef(onBatchQueued);
  useEffect(() => {
    jumpRef.current = onJumpToThread;
    queuedRef.current = onBatchQueued;
  });

  const taskPool = useActiveTaskPool({
    onBackgroundTaskCompleted: (slot, report) => {
      const title = (slot.threadId ? threads.find((t) => t.id === slot.threadId)?.title : undefined) ?? slot.title;
      const shortTitle = title.length > 32 ? `${title.slice(0, 31)}…` : title;
      const label = report.hasFinishedCanvas ? `Dictamen listo en «${shortTitle}»` : `Tarea completada: «${shortTitle}»`;
      pushToast(label, 'success', slot.threadId ? { actionLabel: 'Abrir', onAction: () => jumpRef.current(slot.threadId!), durationMs: 6000 } : undefined);
    },
    onBatchQueued: (slot, job) => {
      queuedRef.current?.(slot.threadId ?? null, slot.slotKey, job);
    },
  });

  const activeSlotThreadId = taskPool.slots.find((s) => s.slotKey === taskPool.activeSlotKey)?.threadId ?? null;
  const { activateNewThread, activateThread, bindSlotThread, resolveSlotThreadId, activeSlotKey } = taskPool;

  useEffect(() => {
    const targetId = showDemoFallback ? null : activeThreadId;
    if (targetId === activeSlotThreadId) return;
    if (targetId) {
      const match = threads.find((t) => t.id === targetId);
      activateThread(targetId, match?.eveSessionId ?? null, match?.title);
    } else activateNewThread();
  }, [activateNewThread, activateThread, activeSlotThreadId, activeThreadId, showDemoFallback, threads]);

  const liveTasks = useMemo(
    () => buildUnifiedLiveTasks(taskPool.slots, visibleThreads, batchBanners ?? batchBanner, activeThreadId),
    [activeThreadId, batchBanner, batchBanners, taskPool.slots, visibleThreads],
  );
  const liveTaskByThreadId = useMemo(() => {
    const map = new Map<string, UnifiedLiveTask>();
    for (const t of liveTasks) if (t.threadId && !map.has(t.threadId)) map.set(t.threadId, t);
    return map;
  }, [liveTasks]);
  const backgroundTasks = useMemo(
    () =>
      liveTasks.filter(
        (t) =>
          analyticsOpen ||
          (t.kind === 'eve' ? t.slotKey !== activeSlotKey : Boolean(t.threadId && t.threadId !== activeThreadId)),
      ),
    [activeSlotKey, activeThreadId, analyticsOpen, liveTasks],
  );
  const activeBatchBanner =
    batchBanner && (!batchBanner.threadId || batchBanner.threadId === activeThreadId) ? batchBanner : null;
  const pendingArtifacts = useMemo(
    () => mergePendingCanvasArtifacts(taskPool.activePendingArtifacts, activeBatchBanner),
    [activeBatchBanner, taskPool.activePendingArtifacts],
  );

  const handleSessionIdDiscovered = useCallback((slotKey: string, sid: string) => {
    const explicit = resolveSlotThreadId(slotKey) ?? (slotKey === activeSlotKey ? undefined : `thread-eve-${slotKey}`);
    bindSlotThread(slotKey, bindEveSessionId(sid, explicit), sid);
  }, [activeSlotKey, bindEveSessionId, bindSlotThread, resolveSlotThreadId]);

  const handleSyncChatMessages = useCallback((slotKey: string, msgs: WorkspaceMessage[], latestId: string | null) => {
    const explicit = resolveSlotThreadId(slotKey) ?? (slotKey === activeSlotKey ? undefined : `thread-eve-${slotKey}`);
    bindSlotThread(slotKey, syncChatMessages(msgs, latestId, explicit));
  }, [activeSlotKey, bindSlotThread, resolveSlotThreadId, syncChatMessages]);

  return {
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
  };
}
