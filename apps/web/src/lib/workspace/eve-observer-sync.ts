import type { ApprovalWorkflowMode } from '@tariffos/shared-types';
import { applyApprovalPolicyToEnvelope } from './dossier-approval-policy';
import { extractMessagePlainText, toWorkspaceMessageFromEve } from './eve-message-mapper';
import type { WorkspaceMessage } from './types';

export interface EveObserverCachedMsg {
  content: unknown;
  nonTextParts: readonly unknown[];
  settled: boolean;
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

function isTextPart(part: unknown): boolean {
  return Boolean(part && typeof part === 'object' && (part as { type?: unknown }).type === 'text');
}

function extractNonTextParts(content: readonly unknown[]): unknown[] {
  const parts: unknown[] = [];
  for (const part of content) {
    if (!isTextPart(part)) parts.push(part);
  }
  return parts;
}

function sameNonTextParts(prev: readonly unknown[], content: readonly unknown[]): boolean {
  let idx = 0;
  for (const part of content) {
    if (isTextPart(part)) continue;
    if (idx >= prev.length || prev[idx] !== part) return false;
    idx += 1;
  }
  return idx === prev.length;
}

function buildSyncSignature(mappedAll: readonly WorkspaceMessage[], isRunning: boolean): string {
  const parts: string[] = [isRunning ? 'streaming' : 'settled'];
  for (const m of mappedAll) {
    const canvasSig =
      m.envelope?.canvasComponents
        .map((c) => (c.type === 'dossier' ? `${c.id}:${c.reviewStatus}` : c.id))
        .join(',') ?? '';
    parts.push(
      `${m.id}|${m.role}|${isRunning ? '' : m.text}|${m.envelope?.classificationStatus ?? ''}|${canvasSig}`,
    );
  }
  return parts.join('\u001f');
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

    const sameConfig =
      Boolean(cached) &&
      cached!.jurisdictionId === params.jurisdictionId &&
      cached!.mode === params.approvalWorkflowMode;
    const exactHit =
      sameConfig &&
      cached!.content === msg.content &&
      (params.isRunning || cached!.settled);
    const streamingTextOnlyHit =
      sameConfig &&
      params.isRunning &&
      sameNonTextParts(cached!.nonTextParts, msg.content);

    if (exactHit || streamingTextOnlyHit) {
      normalized = cached!.normalized;
      envSig = cached!.envSig;
      if (streamingTextOnlyHit) {
        const nextText = extractMessagePlainText(msg.content);
        if (nextText !== normalized.text) {
          normalized = { ...normalized, text: nextText };
          cached!.normalized = normalized;
        }
        cached!.content = msg.content;
        cached!.settled = false;
      }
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
        nonTextParts: extractNonTextParts(msg.content),
        settled: !params.isRunning,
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

  const signature =
    params.isRunning && !latestCanvasMsgId ? '' : buildSyncSignature(mappedAll, params.isRunning);

  return { mappedAll, latestCanvasMsgId, newEnvelopes, signature };
}
