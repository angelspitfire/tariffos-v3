import type { CanvasArtifactKind } from './canvas-artifacts';
import { projectEveMessageContent } from './eve-turn-projection';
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

/**
 * Extracts active streaming Canvas artifacts from live Eve tool-call parts.
 * Reuses single-pass cached projection so plain Q&A or settled turns do zero extra work.
 */
export function extractPendingCanvasArtifactsFromEve(
  messages: readonly { id?: string; role?: string; content?: readonly unknown[] }[],
  isRunning: boolean,
): PendingCanvasArtifact[] {
  if (!isRunning) return [];
  const byKind = new Map<CanvasArtifactKind, PendingCanvasArtifact>();
  for (const msg of messages) {
    if (msg.role !== 'assistant' || !Array.isArray(msg.content)) continue;
    const projected = projectEveMessageContent(msg.content);
    for (const [kind, artifact] of projected.pendingArtifactsByKind) byKind.set(kind, artifact);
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
