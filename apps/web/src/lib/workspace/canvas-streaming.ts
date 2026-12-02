import type { CanvasArtifactKind } from './canvas-artifacts';
import { getEveToolActivity } from './eve-tool-labels';
import type { BatchBannerState } from './use-batch-job';

export interface PendingCanvasArtifact {
  key: string;
  kind: CanvasArtifactKind;
  kindLabel: string;
  phaseLabel: string;
  subject?: string;
  progressPct?: number;
  startedAt?: string;
}

const CANVAS_TOOL_KIND: Record<string, { kind: CanvasArtifactKind; kindLabel: string }> = {
  classify_item: { kind: 'dossier', kindLabel: 'Dictamen' },
  calculate_duties: { kind: 'calculator', kindLabel: 'Tributos CIF' },
  analyze_invoice_manifest: { kind: 'batch_manifest', kindLabel: 'Lote' },
  enqueue_invoice_batch: { kind: 'batch_manifest', kindLabel: 'Lote' },
};

const SUBJECT_MAX_LEN = 72;

function toRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function readPreliminaryPhase(result: unknown): string | undefined {
  const rec = toRecord(result);
  const phase = rec?.phase;
  return typeof phase === 'string' && phase.trim() ? phase.trim() : undefined;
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

/**
 * Extracts active streaming Canvas artifacts from live Eve tool-call parts.
 * Ignores non-Canvas tools (search, BCV rate, verification, skills) so plain Q&A never opens Canvas.
 */
export function extractPendingCanvasArtifactsFromEve(
  messages: readonly { id?: string; role?: string; content?: readonly unknown[] }[],
  isRunning: boolean,
): PendingCanvasArtifact[] {
  if (!isRunning) return [];
  const byKind = new Map<CanvasArtifactKind, PendingCanvasArtifact>();

  for (const msg of messages) {
    if (msg.role !== 'assistant' || !Array.isArray(msg.content)) continue;
    for (let idx = 0; idx < msg.content.length; idx += 1) {
      const part = toRecord(msg.content[idx]);
      if (!part || part.type !== 'tool-call' || typeof part.toolName !== 'string') continue;
      const target = CANVAS_TOOL_KIND[part.toolName];
      if (!target) continue;
      if (part.isError === true) continue;
      const isPreliminary = part.isPreliminary === true;
      const hasResult = part.result !== undefined;
      if (hasResult && !isPreliminary) continue;

      const toolCallId =
        typeof part.toolCallId === 'string' && part.toolCallId.trim()
          ? part.toolCallId
          : `${part.toolName}-${idx}`;
      const phase = isPreliminary ? readPreliminaryPhase(part.result) : undefined;
      const activity = getEveToolActivity(part.toolName, false, part.args, phase);

      byKind.set(target.kind, {
        key: `pending:${toolCallId}`,
        kind: target.kind,
        kindLabel: target.kindLabel,
        phaseLabel: activity.label,
        subject: readSubject(part.args),
      });
    }
  }

  return Array.from(byKind.values());
}

/** Builds a pending Canvas artifact descriptor for an active Inngest/multipart batch upload. */
export function buildPendingBatchArtifact(banner: BatchBannerState | null): PendingCanvasArtifact | null {
  if (!banner) return null;
  return {
    key: 'pending:batch-upload',
    kind: 'batch_manifest',
    kindLabel: 'Lote',
    phaseLabel: banner.progress?.label ?? 'Procesando manifiesto…',
    subject: banner.fileName,
    progressPct: banner.progress?.progressPct,
  };
}

/** Merges Eve tool-call pending artifacts with an active batch upload banner without duplicates. */
export function mergePendingCanvasArtifacts(
  evePending: readonly PendingCanvasArtifact[],
  batchBanner: BatchBannerState | null,
): PendingCanvasArtifact[] {
  const batchArt = buildPendingBatchArtifact(batchBanner);
  if (!batchArt) return [...evePending];
  const hasBatch = evePending.some((p) => p.kind === 'batch_manifest');
  return hasBatch ? [...evePending] : [...evePending, batchArt];
}

/** Structural equality check to suppress redundant React state syncs during token deltas. */
export function arePendingArtifactsEqual(
  a: readonly PendingCanvasArtifact[],
  b: readonly PendingCanvasArtifact[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.key !== y.key ||
      x.kind !== y.kind ||
      x.phaseLabel !== y.phaseLabel ||
      x.subject !== y.subject ||
      x.progressPct !== y.progressPct
    ) {
      return false;
    }
  }
  return true;
}
