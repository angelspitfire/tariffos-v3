import type { A2UIComparisonCandidate, A2UIMerceologicalSheet, DossierApprovalMeta } from '@tariffos/shared-types';
import { deriveThreadProcessSnapshot } from './thread-process-meta';
import type { BatchItemConfirmation, WorkspaceMessage, WorkspaceThread } from './types';
import {
  applyOverlayToEnvelope,
  type BatchItemOverlayPatch,
  type DossierOverlayPatch,
  type MessageOperatorOverlay,
  type ThreadOperatorOverlay,
  type WorkspaceOverlayState,
} from './workspace-overlay-projection';

export { applyOverlayToEnvelope };
export type { BatchItemOverlayPatch, DossierOverlayPatch, MessageOperatorOverlay, ThreadOperatorOverlay, WorkspaceOverlayState };

function updateMessagePatch(
  state: WorkspaceOverlayState,
  threadId: string,
  messageId: string,
  updater: (prev: MessageOperatorOverlay) => MessageOperatorOverlay,
): WorkspaceOverlayState {
  const threadMap = state[threadId] ?? {};
  return { ...state, [threadId]: { ...threadMap, [messageId]: updater(threadMap[messageId] ?? {}) } };
}

export function recordDossierSealInOverlay(state: WorkspaceOverlayState, threadId: string, messageId: string, approvalMeta: DossierApprovalMeta): WorkspaceOverlayState {
  return updateMessagePatch(state, threadId, messageId, (prev) => ({ ...prev, dossier: { ...prev.dossier, reviewStatus: 'approved', approvalMeta } }));
}

export function recordDossierReviewRequestInOverlay(state: WorkspaceOverlayState, threadId: string, messageId: string, approvalMeta?: DossierApprovalMeta): WorkspaceOverlayState {
  return updateMessagePatch(state, threadId, messageId, (prev) => ({
    ...prev,
    dossier: { ...prev.dossier, reviewStatus: 'in_review', ...(approvalMeta ? { approvalMeta } : {}) },
  }));
}

export function recordCandidateAdoptionInOverlay(state: WorkspaceOverlayState, threadId: string, messageId: string, candidate: A2UIComparisonCandidate): WorkspaceOverlayState {
  return updateMessagePatch(state, threadId, messageId, (prev) => ({ ...prev, dossier: { ...prev.dossier, adoptedCandidate: candidate } }));
}

export function recordDossierSheetEditInOverlay(state: WorkspaceOverlayState, threadId: string, messageId: string, merceologicalSheet: A2UIMerceologicalSheet): WorkspaceOverlayState {
  return updateMessagePatch(state, threadId, messageId, (prev) => ({ ...prev, dossier: { ...prev.dossier, merceologicalSheet } }));
}

export function recordBatchItemConfirmationInOverlay(
  state: WorkspaceOverlayState,
  threadId: string,
  messageId: string,
  lineNumber: number,
  confirmation: BatchItemConfirmation,
): WorkspaceOverlayState {
  return updateMessagePatch(state, threadId, messageId, (prev) => ({
    ...prev,
    batchItems: {
      ...(prev.batchItems ?? {}),
      [lineNumber]: {
        hsCode: confirmation.hsCode,
        adValoremPercent: confirmation.adValoremPercent,
        legalRegime: confirmation.legalRegime,
        operatorAnswers: confirmation.answers,
        ...(confirmation.merceologicalSheet ? { merceologicalSheet: confirmation.merceologicalSheet } : {}),
        status: 'classified',
        workflowItemState: 'classified',
      },
    },
  }));
}

export function applyOverlayToMessages(messages: readonly WorkspaceMessage[], threadOverlay?: ThreadOperatorOverlay): WorkspaceMessage[] {
  if (!threadOverlay) return [...messages];
  return messages.map((msg) => (threadOverlay[msg.id] && msg.envelope ? { ...msg, envelope: applyOverlayToEnvelope(msg.envelope, threadOverlay[msg.id]) } : msg));
}

export function extractOverlayFromThread(thread: WorkspaceThread | null): ThreadOperatorOverlay {
  if (!thread) return {};
  const result: ThreadOperatorOverlay = {};
  for (const msg of thread.messages) {
    if (!msg.envelope) continue;
    const msgOverlay: MessageOperatorOverlay = {};
    const comparison = msg.envelope.canvasComponents.find((c) => c.type === 'comparison');
    const recCand = comparison?.candidates.find((c) => c.recommended);
    for (const comp of msg.envelope.canvasComponents) {
      if (comp.type === 'dossier') {
        const hasStatus = comp.reviewStatus === 'approved' || comp.reviewStatus === 'in_review';
        const hasSheet = Boolean(comp.merceologicalSheet?.confirmedByUser);
        const adoptedCandidate =
          recCand &&
          comp.hsCode === recCand.hsCode &&
          comp.confidenceReason === recCand.rgiRationale
            ? {
                ...recCand,
                title: comp.officialDescription || recCand.title,
                ...(comp.confidencePct !== undefined ? { confidencePct: comp.confidencePct } : {}),
                ...(comp.confidenceLevel ? { confidenceLabel: comp.confidenceLevel } : {}),
              }
            : undefined;
        if (hasStatus || hasSheet || adoptedCandidate) {
          msgOverlay.dossier = {
            ...(hasStatus ? { reviewStatus: comp.reviewStatus, approvalMeta: comp.approvalMeta } : {}),
            ...(hasSheet && comp.merceologicalSheet ? { merceologicalSheet: comp.merceologicalSheet } : {}),
            ...(adoptedCandidate ? { adoptedCandidate } : {}),
          };
        }
      } else if (comp.type === 'batch_manifest') {
        for (const item of comp.items) {
          const hasConfirmedAnswers = Boolean(item.operatorAnswers && Object.keys(item.operatorAnswers).length > 0);
          const hasConfirmedSheet = Boolean(item.merceologicalSheet?.confirmedByUser);
          if (item.workflowItemState === 'classified' && (hasConfirmedAnswers || hasConfirmedSheet)) {
            msgOverlay.batchItems = {
              ...(msgOverlay.batchItems ?? {}),
              [item.lineNumber]: {
                hsCode: item.hsCode,
                adValoremPercent: item.adValoremPercent,
                legalRegime: item.legalRegime,
                operatorAnswers: item.operatorAnswers ?? {},
                ...(item.merceologicalSheet ? { merceologicalSheet: item.merceologicalSheet } : {}),
                status: 'classified',
                workflowItemState: 'classified',
              },
            };
          }
        }
      }
    }
    if (msgOverlay.dossier || msgOverlay.batchItems) result[msg.id] = msgOverlay;
  }
  return result;
}

export function mergeThreadOverlays(base: ThreadOperatorOverlay, explicit?: ThreadOperatorOverlay): ThreadOperatorOverlay {
  if (!explicit) return base;
  const merged: ThreadOperatorOverlay = { ...base };
  for (const [msgId, patch] of Object.entries(explicit)) {
    const prev = merged[msgId];
    merged[msgId] = {
      ...(prev?.dossier || patch.dossier ? { dossier: { ...prev?.dossier, ...patch.dossier } } : {}),
      ...(prev?.batchItems || patch.batchItems ? { batchItems: { ...prev?.batchItems, ...patch.batchItems } } : {}),
    };
  }
  return merged;
}

/** Applies a candidate adoption or edited merceological sheet mutation to a persisted thread. */
export function applyMessageCanvasMutationToThread(
  thread: WorkspaceThread,
  targetMessageId: string | null,
  patch: MessageOperatorOverlay,
): { thread: WorkspaceThread; mutatedMessageId: string | null } {
  const messages = [...thread.messages];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg?.envelope || (targetMessageId && msg.id !== targetMessageId)) continue;
    if (!msg.envelope.canvasComponents.some((c) => c.type === 'dossier' || c.type === 'comparison')) continue;
    messages[i] = { ...msg, envelope: applyOverlayToEnvelope(msg.envelope, patch) };
    const snap = deriveThreadProcessSnapshot({ ...thread, messages });
    return {
      mutatedMessageId: msg.id,
      thread: {
        ...thread,
        messages,
        updatedAt: new Date().toISOString(),
        processKind: snap.processKind,
        operationalStatus: snap.operationalStatus,
        primaryHsCode: snap.primaryHsCode,
        itemProgress: snap.itemProgress,
      },
    };
  }
  return { thread, mutatedMessageId: null };
}
