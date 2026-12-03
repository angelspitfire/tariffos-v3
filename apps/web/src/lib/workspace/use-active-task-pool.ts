'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  areLiveRuntimeReportsEqual,
  pruneInactiveTaskSlots,
  type LiveRuntimeReport,
  type QueuedBatchRef,
  type TaskSlot,
} from './active-task-pool';

const BACKGROUND_UNMOUNT_DELAY_MS = 150;

export interface UseActiveTaskPoolParams {
  onBackgroundTaskCompleted?: (slot: TaskSlot, report: LiveRuntimeReport) => void;
  onBatchQueued?: (slot: TaskSlot, job: QueuedBatchRef) => void;
}

function createSlot(params: { slotKey: string; threadId: string | null; eveSessionId: string | null; title: string }): TaskSlot {
  return {
    ...params,
    isRunning: false,
    phaseLabel: '',
    pendingArtifacts: [],
    startedAt: Date.now(),
  };
}

/**
 * Maintains mounted Eve surfaces for any background running tasks (up to 4) when
 * switching threads, and auto-unmounts + notifies when a background run settles.
 */
export function useActiveTaskPool(params?: UseActiveTaskPoolParams) {
  const seqRef = useRef(1);
  const [slots, setSlots] = useState<TaskSlot[]>(() => [
    createSlot({ slotKey: 'slot-1', threadId: null, eveSessionId: null, title: 'Nueva tarea' }),
  ]);
  const [activeSlotKey, setActiveSlotKey] = useState<string>('slot-1');

  const slotsRef = useRef(slots);
  const activeSlotKeyRef = useRef(activeSlotKey);
  const slotThreadMapRef = useRef<Map<string, string>>(new Map());
  const reportMapRef = useRef<Map<string, LiveRuntimeReport>>(new Map());
  const timersRef = useRef<Map<string, number>>(new Map());
  const seenBatchIdsRef = useRef<Set<string>>(new Set());
  const onCompletedRef = useRef(params?.onBackgroundTaskCompleted);
  const onBatchQueuedRef = useRef(params?.onBatchQueued);
  useEffect(() => {
    slotsRef.current = slots;
    activeSlotKeyRef.current = activeSlotKey;
    onCompletedRef.current = params?.onBackgroundTaskCompleted;
    onBatchQueuedRef.current = params?.onBatchQueued;
  });

  useEffect(
    () => () => {
      for (const timer of timersRef.current.values()) window.clearTimeout(timer);
      timersRef.current.clear();
    },
    [],
  );

  const commitSlots = useCallback((updater: (prev: TaskSlot[]) => TaskSlot[]) => {
    const next = updater(slotsRef.current);
    const liveKeys = new Set(next.map((s) => s.slotKey));
    for (const key of slotThreadMapRef.current.keys()) {
      if (!liveKeys.has(key)) slotThreadMapRef.current.delete(key);
    }
    for (const key of reportMapRef.current.keys()) {
      if (!liveKeys.has(key)) reportMapRef.current.delete(key);
    }
    for (const [key, timer] of timersRef.current.entries()) {
      if (!liveKeys.has(key)) {
        window.clearTimeout(timer);
        timersRef.current.delete(key);
      }
    }
    slotsRef.current = next;
    setSlots(next);
  }, []);

  const activateThread = useCallback((threadId: string, eveSessionId: string | null, title?: string) => {
    const existing = slotsRef.current.find((s) => s.threadId === threadId);
    if (existing) {
      activeSlotKeyRef.current = existing.slotKey;
      setActiveSlotKey(existing.slotKey);
      commitSlots((prev) => pruneInactiveTaskSlots(prev, existing.slotKey));
      return existing.slotKey;
    }
    const nextKey = `slot-${++seqRef.current}`;
    slotThreadMapRef.current.set(nextKey, threadId);
    const created = createSlot({ slotKey: nextKey, threadId, eveSessionId, title: title || 'Tarea en curso' });
    activeSlotKeyRef.current = nextKey;
    setActiveSlotKey(nextKey);
    commitSlots((prev) => pruneInactiveTaskSlots([...prev, created], nextKey));
    return nextKey;
  }, [commitSlots]);

  const activateNewThread = useCallback(() => {
    const nextKey = `slot-${++seqRef.current}`;
    const created = createSlot({ slotKey: nextKey, threadId: null, eveSessionId: null, title: 'Nueva tarea' });
    activeSlotKeyRef.current = nextKey;
    setActiveSlotKey(nextKey);
    commitSlots((prev) => pruneInactiveTaskSlots([...prev, created], nextKey));
    return nextKey;
  }, [commitSlots]);

  const activateSlot = useCallback((slotKey: string) => {
    if (!slotsRef.current.some((s) => s.slotKey === slotKey)) return;
    activeSlotKeyRef.current = slotKey;
    setActiveSlotKey(slotKey);
    commitSlots((prev) => pruneInactiveTaskSlots(prev, slotKey));
  }, [commitSlots]);

  const bindSlotThread = useCallback((slotKey: string, threadId: string, eveSessionId?: string | null, title?: string) => {
    slotThreadMapRef.current.set(slotKey, threadId);
    commitSlots((prev) =>
      prev.map((s) =>
        s.slotKey === slotKey
          ? {
              ...s,
              threadId,
              ...(eveSessionId !== undefined ? { eveSessionId } : {}),
              ...(title ? { title } : {}),
            }
          : s,
      ),
    );
  }, [commitSlots]);

  const reportSlotStatus = useCallback((slotKey: string, report: LiveRuntimeReport) => {
    const last = reportMapRef.current.get(slotKey);
    if (last && areLiveRuntimeReportsEqual(last, report)) return;
    reportMapRef.current.set(slotKey, report);

    const prevSlot = slotsRef.current.find((s) => s.slotKey === slotKey);
    if (!prevSlot) return;

    const updatedSlot: TaskSlot = {
      ...prevSlot,
      isRunning: report.isRunning,
      phaseLabel: report.phaseLabel,
      pendingArtifacts: report.pendingArtifacts,
    };
    commitSlots((prev) => prev.map((s) => (s.slotKey === slotKey ? updatedSlot : s)));

    if (report.queuedBatchJob && !seenBatchIdsRef.current.has(report.queuedBatchJob.filingId)) {
      seenBatchIdsRef.current.add(report.queuedBatchJob.filingId);
      onBatchQueuedRef.current?.(updatedSlot, report.queuedBatchJob);
    }

    const wasRunning = prevSlot.isRunning;
    if (wasRunning && !report.isRunning && slotKey !== activeSlotKeyRef.current) {
      if (!report.queuedBatchJob) onCompletedRef.current?.(updatedSlot, report);
      const prevTimer = timersRef.current.get(slotKey);
      if (prevTimer) window.clearTimeout(prevTimer);
      const timer = window.setTimeout(() => {
        timersRef.current.delete(slotKey);
        commitSlots((prev) => pruneInactiveTaskSlots(prev, activeSlotKeyRef.current));
      }, BACKGROUND_UNMOUNT_DELAY_MS);
      timersRef.current.set(slotKey, timer);
    }
  }, [commitSlots]);

  const removeSlotForThread = useCallback((threadId: string) => {
    commitSlots((prev) => {
      const remaining = prev.filter((s) => s.threadId !== threadId || s.slotKey === activeSlotKeyRef.current);
      return remaining.map((s) => (s.threadId === threadId ? { ...s, threadId: null, isRunning: false, pendingArtifacts: [] } : s));
    });
  }, [commitSlots]);

  const resolveSlotThreadId = useCallback(
    (slotKey: string): string | null => slotThreadMapRef.current.get(slotKey) ?? slotsRef.current.find((s) => s.slotKey === slotKey)?.threadId ?? null,
    [],
  );

  const activePendingArtifacts = slots.find((s) => s.slotKey === activeSlotKey)?.pendingArtifacts ?? [];

  return {
    slots,
    activeSlotKey,
    activePendingArtifacts,
    activateThread,
    activateNewThread,
    activateSlot,
    bindSlotThread,
    reportSlotStatus,
    resolveSlotThreadId,
    removeSlotForThread,
  };
}
