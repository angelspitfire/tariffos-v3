import { findDossierMessage } from './seal-state';
import {
  appendProcessEventToThread,
  mergeSyncedMessagesIntoThread,
  updateBatchItemFiscalProposalInThread,
  updateBatchItemInThread,
  updateDossierInThread,
} from './thread-mutations';
import type { WorkspaceThread } from './types';
import {
  applyMessageCanvasMutationToThread,
  recordBatchItemConfirmationInOverlay,
  recordCandidateAdoptionInOverlay,
  recordDossierReviewRequestInOverlay,
  recordDossierSealInOverlay,
  recordDossierSheetEditInOverlay,
} from './workspace-overlay';
import type { WorkspaceSessionAction, WorkspaceSessionState } from './workspace-session-store';

export const sortSessionThreads = (list: WorkspaceThread[]): WorkspaceThread[] =>
  [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export const upsertSortedSessionThread = (threads: WorkspaceThread[], next: WorkspaceThread): WorkspaceThread[] =>
  sortSessionThreads(threads.some((t) => t.id === next.id) ? threads.map((t) => (t.id === next.id ? next : t)) : [next, ...threads]);

type CanvasMutationAction = Extract<
  WorkspaceSessionAction,
  { type: 'SYNC_CHAT_MESSAGES' | 'SEAL_DOSSIER' | 'REQUEST_DOSSIER_REVIEW' | 'ADOPT_CANDIDATE' | 'UPDATE_DOSSIER_SHEET' | 'DECIDE_FISCAL_PROPOSAL' | 'CONFIRM_BATCH_ITEM' }
>;

export function applyWorkspaceCanvasAction(state: WorkspaceSessionState, action: CanvasMutationAction): WorkspaceSessionState {
  const target = state.threads.find((t) => t.id === action.threadId);
  switch (action.type) {
    case 'SYNC_CHAT_MESSAGES': {
      const merged = mergeSyncedMessagesIntoThread(target ?? null, action.threadId, action.synced, action.jurisdictionId, action.author, state.overlay[action.threadId]);
      return { ...state, threads: upsertSortedSessionThread(state.threads, merged) };
    }
    case 'SEAL_DOSSIER': {
      if (!target) return state;
      const msgId = action.hsCode ? (findDossierMessage(target.messages, action.hsCode)?.id ?? action.targetMessageId ?? null) : (action.targetMessageId ?? null);
      const updated = updateDossierInThread(target, msgId, (d) => ({ ...d, reviewStatus: 'approved', approvalMeta: action.approvalMeta }));
      const sealedMsg = msgId ? updated.messages.find((m) => m.id === msgId) : [...updated.messages].reverse().find((m) => m.envelope?.canvasComponents.some((c) => c.type === 'dossier'));
      const overlay = sealedMsg ? recordDossierSealInOverlay(state.overlay, target.id, sealedMsg.id, action.approvalMeta) : state.overlay;
      const withEvt = appendProcessEventToThread(updated, { action: 'approved', actorName: action.actorName, actorUserId: action.actorUserId });
      return { ...state, threads: upsertSortedSessionThread(state.threads, withEvt), overlay };
    }
    case 'REQUEST_DOSSIER_REVIEW': {
      if (!target) return state;
      const updated = updateDossierInThread(target, action.targetMessageId ?? null, (d) => ({ ...d, reviewStatus: 'in_review', approvalMeta: action.approvalMeta }));
      const msg = action.targetMessageId ? updated.messages.find((m) => m.id === action.targetMessageId) : [...updated.messages].reverse().find((m) => m.envelope?.canvasComponents.some((c) => c.type === 'dossier'));
      const overlay = msg ? recordDossierReviewRequestInOverlay(state.overlay, target.id, msg.id, action.approvalMeta) : state.overlay;
      const withAssignee = action.assignedToUserId !== undefined ? { ...updated, assignedToUserId: action.assignedToUserId } : updated;
      const withEvt = appendProcessEventToThread(withAssignee, { action: 'review_requested', actorName: action.actorName, targetName: action.targetName, note: action.note });
      return { ...state, threads: upsertSortedSessionThread(state.threads, withEvt), overlay };
    }
    case 'ADOPT_CANDIDATE': {
      if (!target) return state;
      const { thread, mutatedMessageId } = applyMessageCanvasMutationToThread(target, action.targetMessageId ?? null, { dossier: { adoptedCandidate: action.candidate } });
      if (!mutatedMessageId) return state;
      return { ...state, threads: upsertSortedSessionThread(state.threads, thread), overlay: recordCandidateAdoptionInOverlay(state.overlay, target.id, mutatedMessageId, action.candidate) };
    }
    case 'UPDATE_DOSSIER_SHEET': {
      if (!target) return state;
      const { thread, mutatedMessageId } = applyMessageCanvasMutationToThread(target, action.targetMessageId ?? null, { dossier: { merceologicalSheet: action.sheet } });
      if (!mutatedMessageId) return state;
      return { ...state, threads: upsertSortedSessionThread(state.threads, thread), overlay: recordDossierSheetEditInOverlay(state.overlay, target.id, mutatedMessageId, action.sheet) };
    }
    case 'DECIDE_FISCAL_PROPOSAL': {
      if (!target) return state;
      const updated =
        action.lineNumber !== undefined
          ? updateBatchItemFiscalProposalInThread(
              target,
              action.lineNumber,
              action.proposalId,
              action.decision,
              action.targetMessageId ?? null,
            )
          : updateDossierInThread(target, action.targetMessageId ?? null, (d) => ({
              ...d,
              fiscalProposals: (d.fiscalProposals ?? []).map((p) =>
                p.id === action.proposalId ? { ...p, status: action.decision } : p,
              ),
            }));
      if (updated === target) return state;
      return { ...state, threads: upsertSortedSessionThread(state.threads, updated) };
    }
    case 'CONFIRM_BATCH_ITEM': {
      if (!target) return state;
      const batchMsg = action.targetMessageId ? target.messages.find((m) => m.id === action.targetMessageId) : [...target.messages].reverse().find((m) => m.envelope?.canvasComponents.some((c) => c.type === 'batch_manifest'));
      const overlay = batchMsg ? recordBatchItemConfirmationInOverlay(state.overlay, target.id, batchMsg.id, action.lineNumber, action.confirmation) : state.overlay;
      const updated = updateBatchItemInThread(target, action.lineNumber, action.confirmation, action.targetMessageId ?? null);
      return { ...state, threads: upsertSortedSessionThread(state.threads, updated), overlay };
    }
  }
}
