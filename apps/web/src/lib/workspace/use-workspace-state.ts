'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import type { AgencyRole, ApprovalWorkflowMode, SkuPrecedent, UserProfileSettings } from '@tariffos/shared-types';
import { createEveSyntheticThreadId } from './active-task-pool';
import { createWorkspacePersistence } from './persistence';
import { buildSkuPrecedentFromMessage } from './thread-mutations';
import type { WorkspaceMessage, WorkspaceToast } from './types';
import { useUndoableDelete, type UndoToastAction } from './use-undoable-delete';
import { useWorkspaceAttachments } from './use-workspace-attachments';
import { useWorkspaceHydration } from './use-workspace-hydration';
import { buildWorkspaceSessionActions } from './workspace-session-actions';
import { selectActiveThread, selectActorName, selectJurisdiction } from './workspace-session-selectors';
import {
  createInitialWorkspaceSessionState,
  workspaceSessionReducer,
  type WorkspaceSessionAction,
  type WorkspaceSessionState,
} from './workspace-session-store';

const DEFAULT_TOAST_MS = 2800;

export interface UseWorkspaceStateOptions {
  currentUser?: { userId?: string; fullName?: string; role?: AgencyRole } | null;
}

/** Single React adapter owning the headless workspace session store and persistence side-effects. */
export function useWorkspaceState(options?: UseWorkspaceStateOptions) {
  const persistence = useMemo(() => createWorkspacePersistence(), []);
  const [state, setState] = useState<WorkspaceSessionState>(() => createInitialWorkspaceSessionState());
  const stateRef = useRef(state);

  const dispatch = useCallback((action: WorkspaceSessionAction): WorkspaceSessionState => {
    const next = workspaceSessionReducer(stateRef.current, action);
    stateRef.current = next;
    setState(next);
    return next;
  }, []);

  const persistChangedThread = useCallback(
    (nextState: WorkspaceSessionState, threadId: string) => {
      const saved = nextState.threads.find((t) => t.id === threadId);
      if (saved) void persistence.saveThread(saved);
      return saved;
    },
    [persistence],
  );

  const dismissToast = useCallback(() => dispatch({ type: 'DISMISS_TOAST' }), [dispatch]);
  const pushToast = useCallback(
    (title: string, variant: WorkspaceToast['variant'] = 'info', action?: UndoToastAction) => {
      const id = `toast-${Date.now()}`;
      dispatch({ type: 'SHOW_TOAST', toast: { id, title, variant, actionLabel: action?.actionLabel, onAction: action?.onAction } });
      window.setTimeout(() => dispatch({ type: 'DISMISS_TOAST', toastId: id }), action?.durationMs ?? DEFAULT_TOAST_MS);
    },
    [dispatch],
  );

  const { scheduleDelete } = useUndoableDelete(pushToast, dismissToast);
  useWorkspaceHydration(persistence, dispatch);
  const attachments = useWorkspaceAttachments();

  const activeThread = useMemo(() => selectActiveThread(state), [state]);
  const jurisdiction = useMemo(() => selectJurisdiction(state), [state]);
  const actorName = useMemo(() => selectActorName(state.profile, options?.currentUser), [options?.currentUser, state.profile]);

  const ensureActiveThreadId = useCallback((): string => {
    const current = stateRef.current.activeThreadId;
    if (current) return current;
    const id = createEveSyntheticThreadId(Date.now());
    dispatch({ type: 'SET_ACTIVE_THREAD', threadId: id });
    return id;
  }, [dispatch]);

  const selectThread = useCallback(async (threadId: string) => {
    dispatch({ type: 'SET_ACTIVE_THREAD', threadId });
    const target = stateRef.current.threads.find((t) => t.id === threadId);
    if (target && target.messagesLoaded === false && persistence.loadThreadDetail) {
      const full = await persistence.loadThreadDetail(threadId).catch(() => null);
      if (full) dispatch({ type: 'REPLACE_THREAD_DETAIL', thread: full });
    }
  }, [dispatch, persistence]);

  const updateProfile = useCallback((patch: Partial<UserProfileSettings>): Promise<void> => {
    const next = dispatch({ type: 'UPDATE_PROFILE', patch, now: new Date().toISOString() });
    return persistence.saveUserProfile(next.profile);
  }, [dispatch, persistence]);

  const saveSku = useCallback((precedent: SkuPrecedent) => {
    dispatch({ type: 'SAVE_SKU', precedent });
    void persistence.saveSkuPrecedent(precedent);
    pushToast(`SKU ${precedent.sku} guardado en catálogo.`, 'success');
  }, [dispatch, persistence, pushToast]);

  const saveSkuFromMessage = useCallback((message?: WorkspaceMessage) => {
    const target = message ?? [...(selectActiveThread(stateRef.current)?.messages ?? [])].reverse().find((m) => m.role === 'assistant' && m.envelope);
    const precedent = target ? buildSkuPrecedentFromMessage(target, stateRef.current.profile) : null;
    if (precedent) saveSku(precedent);
  }, [saveSku]);

  const deleteSku = useCallback((id: string) => {
    const removed = stateRef.current.skuPrecedents.find((p) => p.id === id);
    if (!removed) return;
    dispatch({ type: 'REMOVE_SKU', id });
    scheduleDelete({
      key: `sku:${id}`, toastTitle: `SKU ${removed.sku} eliminado.`,
      onRestore: () => dispatch({ type: 'RESTORE_SKU', precedent: removed }),
      onCommit: () => { void persistence.deleteSkuPrecedent(id); },
    });
  }, [dispatch, persistence, scheduleDelete]);

  const deleteThread = useCallback((threadId: string) => {
    const removed = stateRef.current.threads.find((t) => t.id === threadId);
    if (!removed) return;
    const wasActive = stateRef.current.activeThreadId === threadId;
    dispatch({ type: 'REMOVE_THREAD', threadId });
    scheduleDelete({
      key: `thread:${threadId}`, toastTitle: `Conversación «${removed.title}» eliminada.`,
      onRestore: () => dispatch({ type: 'RESTORE_THREAD', thread: removed, restoreActive: wasActive }),
      onCommit: () => { void persistence.deleteThread(threadId); },
    });
  }, [dispatch, persistence, scheduleDelete]);

  const clearLocalData = useCallback(async () => {
    await persistence.clearLocal();
    if (typeof window !== 'undefined') { window.localStorage.clear(); window.sessionStorage.clear(); }
    dispatch({ type: 'CLEAR_LOCAL' });
    pushToast('Caché local e IndexedDB limpiados.', 'info');
  }, [dispatch, persistence, pushToast]);

  const actions = useMemo(
    () => buildWorkspaceSessionActions({
      getState: () => stateRef.current, dispatch, persistChangedThread, ensureActiveThreadId,
      persistence, actorName, currentUser: options?.currentUser, pushToast,
    }),
    [actorName, dispatch, ensureActiveThreadId, options?.currentUser, persistChangedThread, persistence, pushToast],
  );

  return {
    threads: state.threads, threadsLoading: state.threadsLoading, activeThread, activeThreadId: state.activeThreadId,
    jurisdiction, skuPrecedents: state.skuPrecedents, profile: state.profile, profileHydrated: state.profileHydrated, toast: state.toast, ...attachments,
    ...actions,
    setActiveThreadId: useCallback((threadId: string | null) => dispatch({ type: 'SET_ACTIVE_THREAD', threadId }), [dispatch]),
    setJurisdictionId: useCallback((id: string) => updateProfile({ defaultJurisdictionId: id }), [updateProfile]),
    setApprovalWorkflowMode: useCallback((mode: ApprovalWorkflowMode) => updateProfile({ approvalWorkflowMode: mode }), [updateProfile]),
    updateProfile, startNewThread: useCallback(() => dispatch({ type: 'SET_ACTIVE_THREAD', threadId: null }), [dispatch]),
    selectThread, deleteThread, clearLocalData, saveSku, saveSkuFromMessage, deleteSku, pushToast,
  };
}
