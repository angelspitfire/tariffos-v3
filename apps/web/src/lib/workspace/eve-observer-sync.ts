import type { ApprovalWorkflowMode } from '@tariffos/shared-types';
import {
  buildLiveRuntimeReportFromProjection,
  type LiveRuntimeReport,
} from './active-task-pool';
import type { CanvasArtifactKind } from './canvas-artifacts';
import type { PendingCanvasArtifact } from './canvas-streaming';
import { resolveAppliedEnvelopeVariant } from './eve-message-mapper';
import {
  extractPlainTextFromContent,
  projectEveMessageContent,
  sameNonTextParts,
  type EveMessageStructuralProjection,
} from './eve-turn-projection';
import type { WorkspaceMessage } from './types';

export interface EveObserverCachedMsg {
  content: unknown;
  structural: EveMessageStructuralProjection;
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

export interface EveObserverTickResult {
  report: LiveRuntimeReport;
  batch: EveSyncBatchResult;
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

function mapMessageWithCache(
  msg: { id: string; role: 'user' | 'assistant'; createdAt?: Date; content: readonly unknown[] },
  params: {
    isRunning: boolean;
    jurisdictionId: string;
    approvalWorkflowMode: ApprovalWorkflowMode;
    msgCache: Map<string, EveObserverCachedMsg>;
  },
): { normalized: WorkspaceMessage; envSig: string | null; structural: EveMessageStructuralProjection } {
  const cached = params.msgCache.get(msg.id);
  const sameConfig =
    Boolean(cached) &&
    cached!.jurisdictionId === params.jurisdictionId &&
    cached!.mode === params.approvalWorkflowMode;
  const exactHit = sameConfig && cached!.content === msg.content && (params.isRunning || cached!.settled);
  const streamingTextOnlyHit =
    sameConfig && params.isRunning && sameNonTextParts(cached!.structural.nonTextParts, msg.content);

  if (exactHit || streamingTextOnlyHit) {
    let normalized = cached!.normalized;
    if (!exactHit && streamingTextOnlyHit) {
      const plainText = extractPlainTextFromContent(msg.content);
      const nextText =
        plainText ||
        (normalized.envelope?.workflowState === 'needs_input'
          ? normalized.envelope.assistantMessage
          : '');
      if (nextText !== normalized.text) {
        normalized = { ...normalized, text: nextText };
        cached!.normalized = normalized;
      }
      cached!.content = msg.content;
      cached!.settled = false;
    }
    return { normalized, envSig: cached!.envSig, structural: cached!.structural };
  }

  const reuseStructural =
    params.isRunning && cached && sameNonTextParts(cached.structural.nonTextParts, msg.content)
      ? cached.structural
      : undefined;
  const structural = projectEveMessageContent(msg.content, reuseStructural);
  const applied =
    msg.role === 'assistant'
      ? resolveAppliedEnvelopeVariant(structural, params.approvalWorkflowMode)
      : { appliedEnvelope: null, envSig: null };
  const plainText = extractPlainTextFromContent(msg.content);
  const text =
    plainText ||
    (applied.appliedEnvelope?.workflowState === 'needs_input'
      ? applied.appliedEnvelope.assistantMessage
      : '');
  const normalized: WorkspaceMessage = {
    id: msg.id,
    role: msg.role,
    text,
    createdAt: (msg.createdAt ?? new Date()).toISOString(),
    jurisdictionId: params.jurisdictionId,
    ...(applied.appliedEnvelope ? { envelope: applied.appliedEnvelope } : {}),
  };

  params.msgCache.set(msg.id, {
    content: msg.content,
    structural,
    settled: !params.isRunning,
    jurisdictionId: params.jurisdictionId,
    mode: params.approvalWorkflowMode,
    normalized,
    envSig: applied.envSig,
  });
  return { normalized, envSig: applied.envSig, structural };
}

/**
 * Single-pass observer tick computing both the live task/Canvas report and the
 * normalized persistence sync batch without duplicate message/tool traversal.
 */
export function observeEveThreadTick(params: {
  messages: ReadonlyArray<{ id: string; role: string; createdAt?: Date; content: readonly unknown[] }>;
  isRunning: boolean;
  jurisdictionId: string;
  approvalWorkflowMode: ApprovalWorkflowMode;
  msgCache: Map<string, EveObserverCachedMsg>;
  seenEnvelopes: Map<string, string>;
}): EveObserverTickResult {
  const mappedAll: WorkspaceMessage[] = [];
  const newEnvelopes: WorkspaceMessage[] = [];
  const pendingByKind = new Map<CanvasArtifactKind, PendingCanvasArtifact>();
  let lastAssistantProjection: EveMessageStructuralProjection | null = null;
  let latestCanvasMsgId: string | null = null;

  for (const msg of params.messages) {
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    const { normalized, envSig, structural } = mapMessageWithCache(
      msg as { id: string; role: 'user' | 'assistant'; createdAt?: Date; content: readonly unknown[] },
      params,
    );

    if (normalized.role === 'assistant') {
      lastAssistantProjection = structural;
      if (params.isRunning) {
        for (const [kind, artifact] of structural.pendingArtifactsByKind) pendingByKind.set(kind, artifact);
      }
      if (normalized.envelope && envSig) {
        if (params.seenEnvelopes.get(normalized.id) !== envSig) {
          params.seenEnvelopes.set(normalized.id, envSig);
          newEnvelopes.push(normalized);
        }
        if (normalized.envelope.canvasComponents.length > 0) latestCanvasMsgId = normalized.id;
      }
    }

    if (normalized.text || normalized.envelope) mappedAll.push(normalized);
  }

  const signature =
    params.isRunning && !latestCanvasMsgId ? '' : buildSyncSignature(mappedAll, params.isRunning);

  return {
    report: buildLiveRuntimeReportFromProjection({
      isRunning: params.isRunning,
      lastAssistantProjection,
      pendingArtifacts: params.isRunning ? Array.from(pendingByKind.values()) : [],
    }),
    batch: { mappedAll, latestCanvasMsgId, newEnvelopes, signature },
  };
}

/** Backwards-compatible wrapper returning only the normalized sync batch. */
export function collectEveObserverSyncBatch(params: {
  messages: ReadonlyArray<{ id: string; role: string; createdAt?: Date; content: readonly unknown[] }>;
  isRunning: boolean;
  jurisdictionId: string;
  approvalWorkflowMode: ApprovalWorkflowMode;
  msgCache: Map<string, EveObserverCachedMsg>;
  seenEnvelopes: Map<string, string>;
}): EveSyncBatchResult {
  return observeEveThreadTick(params).batch;
}
