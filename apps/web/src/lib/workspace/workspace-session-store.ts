import type {
  A2UIComparisonCandidate,
  A2UIMerceologicalSheet,
  DossierApprovalMeta,
  OperationalStatus,
  SkuPrecedent,
  UserProfileSettings,
} from '@tariffos/shared-types';
import type { WorkspaceToastState } from '@/components/workspace/atoms/WorkspaceToastBanner';
import { appendProcessEventToThread, attachEveSessionToThread, buildThreadWithExternalMessage } from './thread-mutations';
import { DEFAULT_USER_PROFILE, type ActiveThreadBatchJob, type BatchItemConfirmation, type WorkspaceMessage, type WorkspaceThread } from './types';
import type { WorkspaceOverlayState } from './workspace-overlay';
import { applyWorkspaceCanvasAction, sortSessionThreads, upsertSortedSessionThread } from './workspace-session-reducers';

export interface WorkspaceSessionState {
  threads: WorkspaceThread[];
  threadsLoading: boolean;
  activeThreadId: string | null;
  overlay: WorkspaceOverlayState;
  skuPrecedents: SkuPrecedent[];
  profile: UserProfileSettings;
  profileHydrated: boolean;
  toast: WorkspaceToastState | null;
  cloudSynced: { threads: boolean; skus: boolean; profile: boolean };
}

export type WorkspaceSessionAction =
  | { type: 'HYDRATE_LOCAL'; threads: WorkspaceThread[]; skuPrecedents: SkuPrecedent[]; profile: UserProfileSettings | null }
  | { type: 'HYDRATE_CLOUD_THREADS'; threads: WorkspaceThread[] }
  | { type: 'HYDRATE_CLOUD_FAILED' }
  | { type: 'HYDRATE_CLOUD_SKUS'; skuPrecedents: SkuPrecedent[] }
  | { type: 'HYDRATE_CLOUD_PROFILE'; profile: UserProfileSettings | null }
  | { type: 'SET_ACTIVE_THREAD'; threadId: string | null }
  | { type: 'UPSERT_THREAD'; thread: WorkspaceThread }
  | { type: 'REPLACE_THREAD_DETAIL'; thread: WorkspaceThread }
  | { type: 'PATCH_CLIENT_REF'; threadId: string; clientRef: string | null; now: string }
  | { type: 'ASSIGN_REVIEWER'; threadId: string; assignedToUserId: string | null; actorName: string; targetName?: string; note?: string; now: string }
  | { type: 'ARCHIVE_THREAD'; threadId: string; actorName: string }
  | { type: 'UNARCHIVE_THREAD'; threadId: string; now: string }
  | { type: 'SET_OPERATIONAL_STATUS'; threadId: string; operationalStatus: OperationalStatus; now: string }
  | { type: 'REMOVE_THREAD'; threadId: string }
  | { type: 'RESTORE_THREAD'; thread: WorkspaceThread; restoreActive: boolean }
  | { type: 'MERGE_SEARCH_THREADS'; threads: WorkspaceThread[] }
  | { type: 'BIND_EVE_SESSION'; threadId: string; sessionId: string; jurisdictionId: string }
  | { type: 'ATTACH_BATCH_JOB'; threadId: string; activeBatchJob: ActiveThreadBatchJob; jurisdictionId: string; now: string }
  | { type: 'INGEST_EXTERNAL_MESSAGE'; threadId: string; baseThread: WorkspaceThread | null; message: WorkspaceMessage }
  | { type: 'SYNC_CHAT_MESSAGES'; threadId: string; synced: readonly WorkspaceMessage[]; jurisdictionId: string; author?: { userId?: string; fullName?: string } }
  | { type: 'SEAL_DOSSIER'; threadId: string; targetMessageId?: string | null; hsCode?: string; approvalMeta: DossierApprovalMeta; actorName: string; actorUserId?: string }
  | { type: 'REQUEST_DOSSIER_REVIEW'; threadId: string; targetMessageId?: string | null; approvalMeta: DossierApprovalMeta; assignedToUserId?: string | null; targetName?: string; note: string; actorName: string }
  | { type: 'ADOPT_CANDIDATE'; threadId: string; targetMessageId?: string | null; candidate: A2UIComparisonCandidate }
  | { type: 'UPDATE_DOSSIER_SHEET'; threadId: string; targetMessageId?: string | null; sheet: A2UIMerceologicalSheet }
  | { type: 'DECIDE_FISCAL_PROPOSAL'; threadId: string; targetMessageId?: string | null; proposalId: string; decision: 'approved' | 'rejected'; lineNumber?: number }
  | { type: 'CONFIRM_BATCH_ITEM'; threadId: string; targetMessageId?: string | null; lineNumber: number; confirmation: BatchItemConfirmation }
  | { type: 'UPDATE_PROFILE'; patch: Partial<UserProfileSettings>; now: string }
  | { type: 'SAVE_SKU'; precedent: SkuPrecedent }
  | { type: 'REMOVE_SKU'; id: string }
  | { type: 'RESTORE_SKU'; precedent: SkuPrecedent }
  | { type: 'CLEAR_LOCAL' }
  | { type: 'SHOW_TOAST'; toast: WorkspaceToastState }
  | { type: 'DISMISS_TOAST'; toastId?: string };

export function createInitialWorkspaceSessionState(): WorkspaceSessionState {
  return {
    threads: [], threadsLoading: true, activeThreadId: null, overlay: {},
    skuPrecedents: [], profile: DEFAULT_USER_PROFILE, profileHydrated: false, toast: null,
    cloudSynced: { threads: false, skus: false, profile: false },
  };
}

export function workspaceSessionReducer(state: WorkspaceSessionState, action: WorkspaceSessionAction): WorkspaceSessionState {
  switch (action.type) {
    case 'HYDRATE_LOCAL': {
      const canThreads = !state.cloudSynced.threads && action.threads.length > 0;
      const canSkus = !state.cloudSynced.skus && action.skuPrecedents.length > 0;
      const canProfile = !state.cloudSynced.profile && Boolean(action.profile);
      return {
        ...state,
        threads: canThreads && state.threads.length === 0 ? action.threads : state.threads,
        threadsLoading: canThreads ? false : state.threadsLoading,
        skuPrecedents: canSkus ? action.skuPrecedents : state.skuPrecedents,
        profile: canProfile && action.profile ? action.profile : state.profile,
        profileHydrated: state.profileHydrated || Boolean(action.profile),
      };
    }
    case 'HYDRATE_CLOUD_THREADS': {
      const activeId = state.activeThreadId;
      const localActive = activeId ? state.threads.find((t) => t.id === activeId && !action.threads.some((r) => r.id === t.id)) : undefined;
      const merged = localActive ? [localActive, ...action.threads] : action.threads;
      return { ...state, threads: merged, threadsLoading: false, activeThreadId: activeId && !merged.some((t) => t.id === activeId) ? null : activeId, cloudSynced: { ...state.cloudSynced, threads: true } };
    }
    case 'HYDRATE_CLOUD_FAILED':
      return { ...state, threadsLoading: false };
    case 'HYDRATE_CLOUD_SKUS':
      return { ...state, skuPrecedents: action.skuPrecedents, cloudSynced: { ...state.cloudSynced, skus: true } };
    case 'HYDRATE_CLOUD_PROFILE': {
      const keepLocal =
        state.profileHydrated &&
        Boolean(action.profile) &&
        state.profile.updatedAt > action.profile!.updatedAt;
      return {
        ...state,
        profile: keepLocal ? state.profile : (action.profile ?? state.profile),
        profileHydrated: true,
        cloudSynced: { ...state.cloudSynced, profile: true },
      };
    }
    case 'SET_ACTIVE_THREAD':
      return { ...state, activeThreadId: action.threadId };
    case 'UPSERT_THREAD':
      return { ...state, threads: upsertSortedSessionThread(state.threads, action.thread) };
    case 'REPLACE_THREAD_DETAIL':
      return { ...state, threads: state.threads.map((t) => (t.id === action.thread.id ? action.thread : t)) };
    case 'PATCH_CLIENT_REF':
      return { ...state, threads: state.threads.map((t) => (t.id === action.threadId ? { ...t, clientRef: action.clientRef, updatedAt: action.now } : t)) };
    case 'ASSIGN_REVIEWER':
      return { ...state, threads: state.threads.map((t) => (t.id === action.threadId ? appendProcessEventToThread({ ...t, assignedToUserId: action.assignedToUserId, updatedAt: action.now }, { action: 'assigned', actorName: action.actorName, ...(action.targetName ? { targetName: action.targetName } : {}), ...(action.note ? { note: action.note } : {}) }) : t)) };
    case 'ARCHIVE_THREAD':
      return { ...state, threads: state.threads.map((t) => (t.id === action.threadId ? appendProcessEventToThread({ ...t, status: 'archived', operationalStatus: 'archived' }, { action: 'archived', actorName: action.actorName }) : t)), activeThreadId: state.activeThreadId === action.threadId ? null : state.activeThreadId };
    case 'UNARCHIVE_THREAD':
      return { ...state, threads: state.threads.map((t) => (t.id === action.threadId ? { ...t, status: 'regular', operationalStatus: 'processing', updatedAt: action.now } : t)) };
    case 'SET_OPERATIONAL_STATUS':
      return { ...state, threads: state.threads.map((t) => (t.id === action.threadId ? { ...t, operationalStatus: action.operationalStatus, updatedAt: action.now } : t)) };
    case 'REMOVE_THREAD':
      return { ...state, threads: state.threads.filter((t) => t.id !== action.threadId), activeThreadId: state.activeThreadId === action.threadId ? null : state.activeThreadId };
    case 'RESTORE_THREAD':
      return { ...state, threads: sortSessionThreads([action.thread, ...state.threads.filter((t) => t.id !== action.thread.id)]), activeThreadId: action.restoreActive ? action.thread.id : state.activeThreadId };
    case 'MERGE_SEARCH_THREADS': {
      const byId = new Map(state.threads.map((t) => [t.id, t]));
      for (const item of action.threads) {
        const local = byId.get(item.id);
        byId.set(item.id, local && local.messages.length > 0 && item.messagesLoaded === false ? { ...item, messages: local.messages, messagesLoaded: true } : (local ?? item));
      }
      return { ...state, threads: sortSessionThreads(Array.from(byId.values())) };
    }
    case 'BIND_EVE_SESSION': {
      const existing = state.threads.find((t) => t.id === action.threadId) ?? null;
      return { ...state, threads: upsertSortedSessionThread(state.threads, attachEveSessionToThread(existing, action.threadId, action.sessionId, action.jurisdictionId)) };
    }
    case 'ATTACH_BATCH_JOB': {
      const existing = state.threads.find((t) => t.id === action.threadId) ?? null;
      const nextThread: WorkspaceThread = existing
        ? { ...existing, activeBatchJob: action.activeBatchJob, updatedAt: action.now }
        : { id: action.threadId, title: action.activeBatchJob.fileName, jurisdictionId: action.jurisdictionId, status: 'regular', processKind: 'invoice_batch', operationalStatus: 'processing', activeBatchJob: action.activeBatchJob, messagesLoaded: true, messages: [], createdAt: action.now, updatedAt: action.now };
      return { ...state, threads: upsertSortedSessionThread(state.threads, nextThread), activeThreadId: state.activeThreadId ?? action.threadId };
    }
    case 'INGEST_EXTERNAL_MESSAGE': {
      const merged = { ...buildThreadWithExternalMessage(action.baseThread, action.threadId, action.message), activeBatchJob: null };
      return { ...state, threads: upsertSortedSessionThread(state.threads, merged) };
    }
    case 'SYNC_CHAT_MESSAGES':
    case 'SEAL_DOSSIER':
    case 'REQUEST_DOSSIER_REVIEW':
    case 'ADOPT_CANDIDATE':
    case 'UPDATE_DOSSIER_SHEET':
    case 'DECIDE_FISCAL_PROPOSAL':
    case 'CONFIRM_BATCH_ITEM':
      return applyWorkspaceCanvasAction(state, action);
    case 'UPDATE_PROFILE':
      return { ...state, profile: { ...state.profile, ...action.patch, updatedAt: action.now }, profileHydrated: true };
    case 'SAVE_SKU':
      return { ...state, skuPrecedents: [action.precedent, ...state.skuPrecedents.filter((p) => p.id !== action.precedent.id)] };
    case 'REMOVE_SKU':
      return { ...state, skuPrecedents: state.skuPrecedents.filter((p) => p.id !== action.id) };
    case 'RESTORE_SKU':
      return { ...state, skuPrecedents: state.skuPrecedents.some((p) => p.id === action.precedent.id) ? state.skuPrecedents : [action.precedent, ...state.skuPrecedents] };
    case 'CLEAR_LOCAL':
      return { ...state, threads: [], skuPrecedents: [], overlay: {}, activeThreadId: null };
    case 'SHOW_TOAST':
      return { ...state, toast: action.toast };
    case 'DISMISS_TOAST':
      return !action.toastId || state.toast?.id === action.toastId ? { ...state, toast: null } : state;
  }
}
