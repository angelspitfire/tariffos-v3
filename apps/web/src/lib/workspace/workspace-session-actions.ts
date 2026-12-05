import {
  canSealDossier,
  type A2UICanvasComponent,
  type A2UIComparisonCandidate,
  type A2UIMerceologicalSheet,
  type AgencyRole,
  type DossierApprovalMeta,
} from '@tariffos/shared-types';
import type { createWorkspacePersistence } from './persistence';
import type { ActiveThreadBatchJob, BatchItemConfirmation, WorkspaceMessage, WorkspaceToast } from './types';
import { selectJurisdiction } from './workspace-session-selectors';
import type { WorkspaceSessionAction, WorkspaceSessionState } from './workspace-session-store';

interface SessionActionsDeps {
  getState: () => WorkspaceSessionState;
  dispatch: (action: WorkspaceSessionAction) => WorkspaceSessionState;
  persistChangedThread: (nextState: WorkspaceSessionState, threadId: string) => ReturnType<WorkspaceSessionState['threads']['find']>;
  ensureActiveThreadId: () => string;
  persistence: ReturnType<typeof createWorkspacePersistence>;
  actorName: string;
  currentUser?: { userId?: string; fullName?: string; role?: AgencyRole } | null;
  pushToast: (title: string, variant?: WorkspaceToast['variant']) => void;
}

/** Builds imperative workspace actions backed synchronously by the session store reducer. */
export function buildWorkspaceSessionActions(deps: SessionActionsDeps) {
  const { getState, dispatch, persistChangedThread, ensureActiveThreadId, persistence, actorName, currentUser, pushToast } = deps;

  const approveThreadById = (threadId: string, roleOverride?: AgencyRole, target?: { hsCode?: string; msgId?: string | null }): A2UICanvasComponent[] | null => {
    const curr = getState();
    if (!curr.threads.some((t) => t.id === threadId)) return null;
    if (!canSealDossier(roleOverride ?? currentUser?.role ?? 'OWNER', curr.profile.approvalWorkflowMode)) {
      pushToast('Solo un Capacitado Aduanero habilitado puede sellar en modo Revisión obligatoria.', 'warning');
      return null;
    }
    const approvalMeta: DossierApprovalMeta = {
      status: 'approved', updatedAt: new Date().toISOString(), approvedBy: actorName, brokerLicense: curr.profile.brokerLicense,
    };
    const next = dispatch({
      type: 'SEAL_DOSSIER', threadId, targetMessageId: target?.msgId, hsCode: target?.hsCode,
      approvalMeta, actorName, actorUserId: currentUser?.userId,
    });
    const saved = persistChangedThread(next, threadId);
    void persistence.patchThreadMeta?.(threadId, { operationalStatus: 'approved', workflowMode: curr.profile.approvalWorkflowMode, actorName });
    pushToast('Dictamen aprobado y sellado — disponible en Procesos.', 'success');
    const sealedMsg = target?.msgId
      ? saved?.messages.find((m) => m.id === target.msgId)
      : [...(saved?.messages ?? [])].reverse().find((m) => (!target?.hsCode || m.envelope?.canvasComponents.some((c) => c.type === 'dossier' && c.hsCode === target.hsCode)) && m.envelope?.canvasComponents.some((c) => c.type === 'dossier'));
    return sealedMsg?.envelope ? [...sealedMsg.envelope.canvasComponents] : null;
  };

  return {
    approveThreadById,
    approveActiveDossier: (roleOverride?: AgencyRole, target?: { hsCode?: string; msgId?: string | null }) =>
      getState().activeThreadId ? approveThreadById(getState().activeThreadId!, roleOverride, target) : null,
    requestDossierReview: (note: string, assignedToUserId?: string | null, targetName?: string, explicitMsgId?: string | null) => {
      const threadId = getState().activeThreadId;
      if (!threadId) return;
      const approvalMeta: DossierApprovalMeta = { status: 'in_review', updatedAt: new Date().toISOString(), complianceNotes: note };
      persistChangedThread(dispatch({ type: 'REQUEST_DOSSIER_REVIEW', threadId, targetMessageId: explicitMsgId, approvalMeta, assignedToUserId, targetName, note, actorName }), threadId);
      void persistence.patchThreadMeta?.(threadId, { operationalStatus: 'in_review', ...(assignedToUserId !== undefined ? { assignedToUserId } : {}), ...(targetName ? { targetName } : {}), note, actorName });
      pushToast(targetName ? `Enviado a revisión con ${targetName}.` : 'Dictamen marcado en revisión técnica.', 'info');
    },
    updateThreadClientRef: (threadId: string, raw: string | null) => {
      const clientRef = raw?.trim() ? raw.trim() : null;
      dispatch({ type: 'PATCH_CLIENT_REF', threadId, clientRef, now: new Date().toISOString() });
      void persistence.patchThreadMeta?.(threadId, { clientRef });
      pushToast(clientRef ? `Cliente / Ref: ${clientRef}` : 'Etiqueta de cliente removida.', 'info');
    },
    assignThreadReviewer: (threadId: string, assignedToUserId: string | null, note?: string, targetName?: string, actorOverride?: string) => {
      const actor = actorOverride ?? actorName;
      dispatch({ type: 'ASSIGN_REVIEWER', threadId, assignedToUserId, actorName: actor, targetName, note, now: new Date().toISOString() });
      void persistence.patchThreadMeta?.(threadId, { assignedToUserId, actorName: actor, ...(note ? { note } : {}), ...(targetName ? { targetName } : {}) });
      pushToast(targetName ? `Asignado a ${targetName}.` : 'Reasignado a cola técnica.', 'info');
    },
    archiveThread: (threadId: string) => {
      dispatch({ type: 'ARCHIVE_THREAD', threadId, actorName });
      void persistence.patchThreadMeta?.(threadId, { status: 'archived', operationalStatus: 'archived', actorName });
      pushToast('Proceso archivado.', 'info');
    },
    unarchiveThread: (threadId: string) => {
      dispatch({ type: 'UNARCHIVE_THREAD', threadId, now: new Date().toISOString() });
      void persistence.patchThreadMeta?.(threadId, { status: 'regular', operationalStatus: 'processing', actorName });
      pushToast('Proceso restaurado.', 'info');
    },
    changeThreadStatus: (threadId: string, operationalStatus: import('@tariffos/shared-types').OperationalStatus) => {
      dispatch({ type: 'SET_OPERATIONAL_STATUS', threadId, operationalStatus, now: new Date().toISOString() });
      void persistence.patchThreadMeta?.(threadId, { operationalStatus, actorName });
    },
    searchCloudThreads: async (query: string) => {
      const res = await persistence.searchThreads?.({ query, limit: 30 }).catch(() => null);
      if (res?.threads.length) dispatch({ type: 'MERGE_SEARCH_THREADS', threads: res.threads });
    },
    bindEveSessionId: (sessionId: string, explicitThreadId?: string): string => {
      const threadId = explicitThreadId ?? ensureActiveThreadId();
      persistChangedThread(dispatch({ type: 'BIND_EVE_SESSION', threadId, sessionId, jurisdictionId: selectJurisdiction(getState()).id }), threadId);
      return threadId;
    },
    attachThreadBatchJob: (threadId: string, activeBatchJob: ActiveThreadBatchJob): string => {
      persistChangedThread(dispatch({ type: 'ATTACH_BATCH_JOB', threadId, activeBatchJob, jurisdictionId: selectJurisdiction(getState()).id, now: new Date().toISOString() }), threadId);
      return threadId;
    },
    ingestExternalMessage: (message: WorkspaceMessage, explicitThreadId?: string | null): string => {
      const threadId = explicitThreadId ?? ensureActiveThreadId();
      const existing = getState().threads.find((t) => t.id === threadId) ?? null;
      const run = (base: typeof existing) => persistChangedThread(dispatch({ type: 'INGEST_EXTERNAL_MESSAGE', threadId, baseThread: base, message }), threadId);
      if (existing && existing.messagesLoaded === false && persistence.loadThreadDetail) {
        void persistence.loadThreadDetail(threadId).then((loaded) => run(loaded ?? existing)).catch(() => run(existing));
        return threadId;
      }
      run(existing);
      return threadId;
    },
    syncChatMessages: (synced: readonly WorkspaceMessage[], _latestCanvasMsgId: string | null, explicitThreadId?: string): string => {
      const threadId = explicitThreadId ?? ensureActiveThreadId();
      persistChangedThread(dispatch({ type: 'SYNC_CHAT_MESSAGES', threadId, synced, jurisdictionId: selectJurisdiction(getState()).id, author: { userId: currentUser?.userId, fullName: actorName } }), threadId);
      return threadId;
    },
    confirmBatchItem: (lineNumber: number, confirmation: BatchItemConfirmation, explicitMsgId?: string | null) => {
      const threadId = getState().activeThreadId;
      if (!threadId) return;
      persistChangedThread(dispatch({ type: 'CONFIRM_BATCH_ITEM', threadId, targetMessageId: explicitMsgId, lineNumber, confirmation }), threadId);
      pushToast(`Ítem #${lineNumber} confirmado (${confirmation.hsCode}).`, 'success');
    },
    adoptCandidate: (candidate: A2UIComparisonCandidate, explicitMsgId?: string | null) => {
      const threadId = getState().activeThreadId;
      if (!threadId) return;
      const prev = getState();
      const next = dispatch({ type: 'ADOPT_CANDIDATE', threadId, targetMessageId: explicitMsgId, candidate });
      if (next !== prev) { persistChangedThread(next, threadId); pushToast(`Partida ${candidate.hsCode} adoptada en el dictamen.`, 'success'); }
    },
    updateDossierSheet: (sheet: A2UIMerceologicalSheet, explicitMsgId?: string | null) => {
      const threadId = getState().activeThreadId;
      if (!threadId) return;
      const prev = getState();
      const next = dispatch({ type: 'UPDATE_DOSSIER_SHEET', threadId, targetMessageId: explicitMsgId, sheet });
      if (next !== prev) { persistChangedThread(next, threadId); pushToast('Ficha merceológica actualizada en el dictamen.', 'success'); }
    },
    decideFiscalProposal: (
      proposalId: string,
      decision: 'approved' | 'rejected',
      explicitMsgId?: string | null,
      lineNumber?: number,
    ): boolean => {
      const threadId = getState().activeThreadId;
      if (!threadId) return false;
      const prev = getState();
      const next = dispatch({ type: 'DECIDE_FISCAL_PROPOSAL', threadId, targetMessageId: explicitMsgId, proposalId, decision, lineNumber });
      if (next === prev) return false;
      persistChangedThread(next, threadId);
      pushToast(decision === 'approved' ? 'Propuesta fiscal aprobada.' : 'Propuesta fiscal descartada.', 'success');
      return true;
    },
  };
}
