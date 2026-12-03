'use client';

import { useCallback, type MutableRefObject } from 'react';
import type { CanvasTabType, UserProfileSettings } from '@tariffos/shared-types';
import { resolveDefaultCanvasTab } from './canvas-tabs';
import type { IPersistence } from './persistence';
import { attachEveSessionToThread, buildThreadWithExternalMessage, mergeSyncedMessagesIntoThread } from './thread-mutations';
import type { ActiveThreadBatchJob, WorkspaceMessage, WorkspaceThread } from './types';
import type { WorkspaceOverlayState } from './workspace-overlay';

interface UseWorkspaceThreadSyncParams {
  persistence: IPersistence;
  threadsRef: MutableRefObject<WorkspaceThread[]>;
  activeThreadIdRef: MutableRefObject<string | null>;
  overlayRef: MutableRefObject<WorkspaceOverlayState>;
  jurisdictionId: string;
  actorName: string;
  actorUserId?: string;
  autoOpenCanvas: boolean;
  ensureActiveThreadId: () => string;
  persistThread: (thread: WorkspaceThread) => void;
  setActiveThreadId: (id: string | null) => void;
  setSelectedCanvasMsgId: (id: string | null) => void;
  setActiveTab: (tab: CanvasTabType) => void;
}

/** Handles Eve session binding, external batch ingestion, and overlay-preserving sync. */
export function useWorkspaceThreadSync({
  persistence, threadsRef, activeThreadIdRef, overlayRef, jurisdictionId, actorName, actorUserId, autoOpenCanvas,
  ensureActiveThreadId, persistThread, setActiveThreadId, setSelectedCanvasMsgId, setActiveTab,
}: UseWorkspaceThreadSyncParams) {
  const bindEveSessionId = useCallback((sessionId: string, explicitThreadId?: string): string => {
    const targetId = explicitThreadId ?? ensureActiveThreadId();
    const existing = threadsRef.current.find((t) => t.id === targetId) ?? null;
    persistThread(attachEveSessionToThread(existing, targetId, sessionId, jurisdictionId));
    return targetId;
  }, [ensureActiveThreadId, jurisdictionId, persistThread, threadsRef]);

  const attachThreadBatchJob = useCallback((threadId: string, activeBatchJob: ActiveThreadBatchJob): string => {
    const now = new Date().toISOString();
    const existing = threadsRef.current.find((t) => t.id === threadId) ?? null;
    const nextThread: WorkspaceThread = existing
      ? { ...existing, activeBatchJob, updatedAt: now }
      : {
          id: threadId, title: activeBatchJob.fileName, jurisdictionId, status: 'regular',
          processKind: 'invoice_batch', operationalStatus: 'processing', activeBatchJob,
          messagesLoaded: true, messages: [], createdAt: now, updatedAt: now,
        };
    persistThread(nextThread);
    if (!activeThreadIdRef.current) { activeThreadIdRef.current = threadId; setActiveThreadId(threadId); }
    return threadId;
  }, [activeThreadIdRef, jurisdictionId, persistThread, setActiveThreadId, threadsRef]);

  const ingestExternalMessage = useCallback((msg: WorkspaceMessage, explicitThreadId?: string | null): string => {
    const targetId = explicitThreadId ?? ensureActiveThreadId();
    const existing = threadsRef.current.find((t) => t.id === targetId) ?? null;
    const applyAndPersist = (base: WorkspaceThread | null) => {
      persistThread({ ...buildThreadWithExternalMessage(base, targetId, msg), activeBatchJob: null });
      if (msg.envelope?.canvasComponents.length && (targetId === activeThreadIdRef.current || !activeThreadIdRef.current)) {
        setSelectedCanvasMsgId(msg.id);
        setActiveTab(resolveDefaultCanvasTab(msg.envelope.canvasComponents));
      }
    };
    if (existing && existing.messagesLoaded === false && persistence.loadThreadDetail) {
      void persistence.loadThreadDetail(targetId).then((loaded) => applyAndPersist(loaded ?? existing)).catch(() => applyAndPersist(existing));
      return targetId;
    }
    applyAndPersist(existing);
    return targetId;
  }, [activeThreadIdRef, ensureActiveThreadId, persistThread, persistence, setActiveTab, setSelectedCanvasMsgId, threadsRef]);

  const syncChatMessages = useCallback((synced: readonly WorkspaceMessage[], latestCanvasMsgId: string | null, explicitThreadId?: string): string => {
    const targetId = explicitThreadId ?? ensureActiveThreadId();
    const existing = threadsRef.current.find((t) => t.id === targetId) ?? null;
    persistThread(
      mergeSyncedMessagesIntoThread(
        existing, targetId, synced, jurisdictionId,
        { userId: actorUserId, fullName: actorName }, overlayRef.current[targetId],
      ),
    );
    if (targetId === activeThreadIdRef.current && latestCanvasMsgId && autoOpenCanvas) {
      const targetMsg = synced.find((m) => m.id === latestCanvasMsgId);
      if (targetMsg?.envelope?.canvasComponents.length) {
        setSelectedCanvasMsgId(latestCanvasMsgId);
        setActiveTab(resolveDefaultCanvasTab(targetMsg.envelope.canvasComponents));
      }
    }
    return targetId;
  }, [activeThreadIdRef, actorName, actorUserId, autoOpenCanvas, ensureActiveThreadId, jurisdictionId, overlayRef, persistThread, setActiveTab, setSelectedCanvasMsgId, threadsRef]);

  return { bindEveSessionId, attachThreadBatchJob, ingestExternalMessage, syncChatMessages };
}

export function resolveWorkspaceActorName(
  profile: UserProfileSettings,
  currentUser?: { userId?: string; fullName?: string } | null,
): string {
  if (currentUser?.userId && currentUser.userId !== 'local-owner' && currentUser.fullName) return currentUser.fullName;
  return profile.fullName || currentUser?.fullName || 'Operador';
}
