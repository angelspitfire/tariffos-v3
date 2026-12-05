import type { A2UIEnvelope, ApprovalWorkflowMode } from '@tariffos/shared-types';
import type { ToolActivityItem } from '@/components/workspace/molecules/ToolActivityList';
import { applyApprovalPolicyToEnvelope } from './dossier-approval-policy';
import { enrichEnvelopeDocumentMeta } from './eve-document-meta-fallback';
import {
  extractPlainTextFromContent,
  projectEveMessageContent,
  type EveMessageStructuralProjection,
} from './eve-turn-projection';
import type { WorkspaceMessage } from './types';

export { getEveToolActivity, getEveToolLabel } from './eve-tool-labels';

interface AppliedVariantCache {
  appliedEnvelope: A2UIEnvelope | null;
  envSig: string | null;
}

const VARIANT_CACHE = new WeakMap<EveMessageStructuralProjection, Map<string, AppliedVariantCache>>();

/** Extracts plain visible text from assistant-ui message content parts. */
export function extractMessagePlainText(content: readonly unknown[]): string {
  return extractPlainTextFromContent(content);
}

/**
 * Extracts and validates the latest `A2UIEnvelope`, `calculatorComponent`, and dossier review
 * patch produced by Eve tools using the unified `EveToolResultSchema` contract.
 */
export function extractEnvelopeFromToolParts(content: readonly unknown[]): A2UIEnvelope | null {
  return projectEveMessageContent(content).rawEnvelope;
}

/** Returns cached policy-adjusted envelope + signature per structural projection and workflow mode. */
export function resolveAppliedEnvelopeVariant(
  projection: EveMessageStructuralProjection,
  mode: ApprovalWorkflowMode,
): AppliedVariantCache {
  let map = VARIANT_CACHE.get(projection);
  if (!map) {
    map = new Map();
    VARIANT_CACHE.set(projection, map);
  }
  const hit = map.get(mode);
  if (hit) return hit;
  const appliedEnvelope = projection.rawEnvelope
    ? applyApprovalPolicyToEnvelope(projection.rawEnvelope, mode)
    : null;
  const created: AppliedVariantCache = {
    appliedEnvelope,
    envSig: appliedEnvelope ? JSON.stringify(appliedEnvelope) : null,
  };
  map.set(mode, created);
  return created;
}

/** Converts an assistant-ui/Eve message into a TariffOS `WorkspaceMessage`. */
export function toWorkspaceMessageFromEve(params: {
  id: string;
  role: 'user' | 'assistant';
  createdAt?: Date;
  content: readonly unknown[];
  jurisdictionId: string;
}): WorkspaceMessage {
  const envelope =
    params.role === 'assistant' ? extractEnvelopeFromToolParts(params.content) : null;
  const plainText = extractMessagePlainText(params.content);
  const text =
    plainText ||
    (envelope?.workflowState === 'needs_input' ? envelope.assistantMessage : '');

  return {
    id: params.id,
    role: params.role,
    text,
    createdAt: (params.createdAt ?? new Date()).toISOString(),
    jurisdictionId: params.jurisdictionId,
    ...(envelope ? { envelope } : {}),
  };
}

/** Projects an Eve assistant turn for UI rendering, reusing the observer structural cache. */
export function projectEveAssistantTurn(params: {
  id: string;
  createdAt?: Date;
  content: readonly unknown[];
  jurisdictionId: string;
  approvalWorkflowMode: ApprovalWorkflowMode;
}): {
  structural: EveMessageStructuralProjection;
  mappedMessage: WorkspaceMessage;
  plainText: string;
  toolItems: readonly ToolActivityItem[];
  reasoningText: string;
  envSig: string | null;
} {
  const structural = projectEveMessageContent(params.content);
  const { appliedEnvelope: rawAppliedEnvelope, envSig } = resolveAppliedEnvelopeVariant(structural, params.approvalWorkflowMode);
  const plainText = extractPlainTextFromContent(params.content);
  const appliedEnvelope = enrichEnvelopeDocumentMeta(rawAppliedEnvelope, plainText);
  const text = plainText || (appliedEnvelope?.workflowState === 'needs_input' ? appliedEnvelope.assistantMessage : '');

  return {
    structural,
    plainText,
    toolItems: structural.toolItems,
    reasoningText: structural.reasoningText,
    envSig,
    mappedMessage: {
      id: params.id,
      role: 'assistant',
      text,
      createdAt: (params.createdAt ?? new Date()).toISOString(),
      jurisdictionId: params.jurisdictionId,
      ...(appliedEnvelope ? { envelope: appliedEnvelope } : {}),
    },
  };
}
