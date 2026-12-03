import { parseEveToolResult, type A2UIEnvelope } from '@tariffos/shared-types';
import type { ToolActivityItem } from '@/components/workspace/molecules/ToolActivityList';
import type { QueuedBatchRef } from './active-task-pool';
import type { CanvasArtifactKind } from './canvas-artifacts';
import type { PendingCanvasArtifact } from './canvas-streaming';
import { accumulateEveToolResult, createEnvelopeAccumulator, finalizeEveEnvelope } from './eve-envelope-assembly';
import { getEveToolActivity } from './eve-tool-labels';

export interface EveMessageStructuralProjection {
  nonTextParts: readonly unknown[];
  reasoningText: string;
  toolItems: readonly ToolActivityItem[];
  rawEnvelope: A2UIEnvelope | null;
  queuedBatchJob?: QueuedBatchRef;
  hasFinishedCanvas: boolean;
  latestHsCode?: string;
  latestRunningPhaseLabel?: string;
  pendingArtifactsByKind: ReadonlyMap<CanvasArtifactKind, PendingCanvasArtifact>;
}

const CANVAS_TOOL_KIND: Record<string, { kind: CanvasArtifactKind; kindLabel: string }> = {
  classify_item: { kind: 'dossier', kindLabel: 'Dictamen' },
  calculate_duties: { kind: 'calculator', kindLabel: 'Tributos CIF' },
  analyze_invoice_manifest: { kind: 'batch_manifest', kindLabel: 'Lote' },
  enqueue_invoice_batch: { kind: 'batch_manifest', kindLabel: 'Lote' },
};
const SUBJECT_MAX_LEN = 72;

const CONTENT_CACHE = new WeakMap<readonly unknown[], EveMessageStructuralProjection>();

function toRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
}

function readPreliminaryPhase(result: unknown): string | undefined {
  const rec = toRecord(result);
  return typeof rec?.phase === 'string' && rec.phase.trim() ? rec.phase.trim() : undefined;
}

function readSubject(args: unknown): string | undefined {
  const rec = toRecord(args);
  const raw =
    (typeof rec?.description === 'string' && rec.description.trim()) ||
    (typeof rec?.hsCode === 'string' && rec.hsCode.trim()) ||
    (typeof rec?.documentReference === 'string' && rec.documentReference.trim()) ||
    (typeof rec?.query === 'string' && rec.query.trim()) ||
    undefined;
  if (!raw) return undefined;
  return raw.length > SUBJECT_MAX_LEN ? `${raw.slice(0, SUBJECT_MAX_LEN - 1)}…` : raw;
}

export function extractPlainTextFromContent(content: readonly unknown[]): string {
  const chunks: string[] = [];
  for (const part of content) {
    const rec = toRecord(part);
    if (rec?.type === 'text' && typeof rec.text === 'string') chunks.push(rec.text);
  }
  return chunks.join('\n').trim();
}

export function sameNonTextParts(prev: readonly unknown[], content: readonly unknown[]): boolean {
  let idx = 0;
  for (const part of content) {
    const rec = toRecord(part);
    if (rec?.type === 'text') continue;
    if (idx >= prev.length || prev[idx] !== part) return false;
    idx += 1;
  }
  return idx === prev.length;
}

/** Single-pass structural extraction over an Eve message content array, cached by content reference. */
export function projectEveMessageContent(
  content: readonly unknown[],
  reuse?: EveMessageStructuralProjection,
): EveMessageStructuralProjection {
  const cached = CONTENT_CACHE.get(content);
  if (cached) return cached;
  if (reuse && sameNonTextParts(reuse.nonTextParts, content)) {
    CONTENT_CACHE.set(content, reuse);
    return reuse;
  }

  const nonTextParts: unknown[] = [];
  const reasoningChunks: string[] = [];
  const toolItems: ToolActivityItem[] = [];
  const acc = createEnvelopeAccumulator();
  const pendingArtifactsByKind = new Map<CanvasArtifactKind, PendingCanvasArtifact>();
  let queuedBatchJob: QueuedBatchRef | undefined;
  let hasFinishedCanvas = false;
  let latestHsCode: string | undefined;
  let latestRunningPhaseLabel: string | undefined;

  for (let idx = 0; idx < content.length; idx += 1) {
    const raw = content[idx];
    const part = toRecord(raw);
    if (!part) continue;
    if (part.type !== 'text') nonTextParts.push(raw);

    if (part.type === 'reasoning' && typeof part.text === 'string') {
      const trimmed = part.text.trim();
      if (trimmed) reasoningChunks.push(trimmed);
      continue;
    }
    if (part.type !== 'tool-call' || typeof part.toolName !== 'string') continue;

    const isPreliminary = part.isPreliminary === true;
    const isError = part.isError === true;
    const hasResult = part.result !== undefined;
    const preliminaryPhase = isPreliminary ? readPreliminaryPhase(part.result) : undefined;
    const toolCallId =
      typeof part.toolCallId === 'string' && part.toolCallId.trim() ? part.toolCallId : `tc-${idx}`;

    toolItems.push({
      toolCallId,
      toolName: part.toolName,
      args: part.args,
      completed: hasResult && !isPreliminary,
      isError,
      preliminaryPhase,
    });

    if (!isError && (!hasResult || isPreliminary)) {
      const activity = getEveToolActivity(part.toolName, false, part.args, preliminaryPhase);
      latestRunningPhaseLabel = activity.label;
      const target = Object.hasOwn(CANVAS_TOOL_KIND, part.toolName)
        ? CANVAS_TOOL_KIND[part.toolName]
        : undefined;
      if (target) {
        pendingArtifactsByKind.set(target.kind, {
          key: `pending:${toolCallId}`,
          kind: target.kind,
          kindLabel: target.kindLabel,
          phaseLabel: activity.label,
          subject: readSubject(part.args),
        });
      }
      continue;
    }

    if (isError || isPreliminary || !hasResult) continue;
    const parsed = parseEveToolResult(part.result);
    if (parsed) {
      accumulateEveToolResult(acc, parsed);
      if (parsed.kind === 'batch_queued') {
        queuedBatchJob = { filingId: parsed.filingId, fileName: parsed.fileName, totalItems: parsed.totalItems };
      }
    }

    const res = toRecord(part.result);
    const rawEnv = parsed?.kind === 'envelope' ? parsed.envelope : toRecord(res?.envelope);
    const canvas = Array.isArray(rawEnv?.canvasComponents) ? rawEnv.canvasComponents : [];
    const hasCalc = parsed?.kind === 'calculator_patch' || Boolean(toRecord(res?.calculatorComponent));
    if (canvas.length > 0 || hasCalc) {
      hasFinishedCanvas = true;
      for (const comp of canvas) {
        const code = toRecord(comp)?.hsCode;
        if (typeof code === 'string' && code.trim()) latestHsCode = code.trim();
      }
    }
  }

  const projection: EveMessageStructuralProjection = {
    nonTextParts,
    reasoningText: reasoningChunks.join('\n\n'),
    toolItems,
    rawEnvelope: finalizeEveEnvelope(acc),
    queuedBatchJob,
    hasFinishedCanvas,
    latestHsCode,
    latestRunningPhaseLabel,
    pendingArtifactsByKind,
  };
  CONTENT_CACHE.set(content, projection);
  return projection;
}
