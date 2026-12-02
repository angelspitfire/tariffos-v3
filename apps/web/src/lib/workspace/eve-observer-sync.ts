import type { ApprovalWorkflowMode } from '@tariffos/shared-types';
import { applyApprovalPolicyToEnvelope } from './dossier-approval-policy';
import { toWorkspaceMessageFromEve } from './eve-message-mapper';
import type { WorkspaceMessage } from './types';

export interface EveObserverCachedMsg {
  content: unknown;
  jurisdictionId: string;
  mode: ApprovalWorkflowMode;
  normalized: WorkspaceMessage;
  envSig: string | null;
}

export interface EveSyncBatchResult {
  mappedAll: WorkspaceMessage[];
  latestCanvasMsgId: string | null;
  newEnvelopes: WorkspaceMessage[];
  signature: string;
}

/**
 * Normalizes raw Eve thread messages, detects newly discovered A2UI envelopes,
 * and builds a stable sync signature to suppress streaming token churn.
 */
export function collectEveObserverSyncBatch(params: {
  messages: ReadonlyArray<{
    id: string;
    role: string;
    createdAt?: Date;
    content: readonly unknown[];
  }>;
  isRunning: boolean;
  jurisdictionId: string;
  approvalWorkflowMode: ApprovalWorkflowMode;
  msgCache: Map<string, EveObserverCachedMsg>;
  seenEnvelopes: Map<string, string>;
}): EveSyncBatchResult {
  const mappedAll: WorkspaceMessage[] = [];
  const newEnvelopes: WorkspaceMessage[] = [];
  let latestCanvasMsgId: string | null = null;

  for (const msg of params.messages) {
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    const cached = params.msgCache.get(msg.id);
    let normalized: WorkspaceMessage;
    let envSig: string | null = null;

    if (
      cached &&
      cached.content === msg.content &&
      cached.jurisdictionId === params.jurisdictionId &&
      cached.mode === params.approvalWorkflowMode
    ) {
      normalized = cached.normalized;
      envSig = cached.envSig;
    } else {
      const mapped = toWorkspaceMessageFromEve({
        id: msg.id,
        role: msg.role,
        createdAt: msg.createdAt,
        content: msg.content,
        jurisdictionId: params.jurisdictionId,
      });
      normalized = mapped.envelope
        ? {
            ...mapped,
            envelope: applyApprovalPolicyToEnvelope(mapped.envelope, params.approvalWorkflowMode),
          }
        : mapped;
      envSig =
        normalized.role === 'assistant' && normalized.envelope
          ? JSON.stringify(normalized.envelope)
          : null;
      params.msgCache.set(msg.id, {
        content: msg.content,
        jurisdictionId: params.jurisdictionId,
        mode: params.approvalWorkflowMode,
        normalized,
        envSig,
      });
    }

    if (normalized.role === 'assistant' && normalized.envelope && envSig) {
      if (params.seenEnvelopes.get(normalized.id) !== envSig) {
        params.seenEnvelopes.set(normalized.id, envSig);
        newEnvelopes.push(normalized);
      }
      if (normalized.envelope.canvasComponents.length > 0) {
        latestCanvasMsgId = normalized.id;
      }
    }

    if (normalized.text || normalized.envelope) {
      mappedAll.push(normalized);
    }
  }

  const signature = JSON.stringify([
    params.isRunning ? 'streaming' : 'settled',
    ...mappedAll.map((m) => [
      m.id,
      m.role,
      ...(params.isRunning ? [] : [m.text]),
      m.envelope?.classificationStatus ?? null,
      m.envelope?.canvasComponents.map((c) => (c.type === 'dossier' ? `${c.id}:${c.reviewStatus}` : c.id)) ?? [],
    ]),
  ]);

  return { mappedAll, latestCanvasMsgId, newEnvelopes, signature };
}
