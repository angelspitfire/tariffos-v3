import { parseEveToolResult } from '@tariffos/shared-types';
import {
  arePendingArtifactsEqual,
  extractPendingCanvasArtifactsFromEve,
  type PendingCanvasArtifact,
} from './canvas-streaming';
import { getEveToolActivity } from './eve-tool-labels';
import type { WorkspaceThread } from './types';
import type { BatchBannerState } from './use-batch-job';

export const MAX_BACKGROUND_TASK_SLOTS = 4;

export interface QueuedBatchRef {
  filingId: string;
  fileName: string;
  totalItems: number;
}

export interface LiveRuntimeReport {
  isRunning: boolean;
  phaseLabel: string;
  pendingArtifacts: PendingCanvasArtifact[];
  hasFinishedCanvas: boolean;
  latestHsCode?: string;
  queuedBatchJob?: QueuedBatchRef;
}

export interface TaskSlot {
  slotKey: string;
  threadId: string | null;
  eveSessionId: string | null;
  title: string;
  isRunning: boolean;
  phaseLabel: string;
  pendingArtifacts: PendingCanvasArtifact[];
  startedAt: number;
}

export interface UnifiedLiveTask {
  id: string;
  kind: 'eve' | 'batch';
  slotKey?: string;
  threadId: string | null;
  title: string;
  phaseLabel: string;
  progressPct?: number;
}

function toRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
}

function readPreliminaryPhase(result: unknown): string | undefined {
  const rec = toRecord(result);
  return typeof rec?.phase === 'string' && rec.phase.trim() ? rec.phase.trim() : undefined;
}

function inspectAssistantCanvasOutcome(
  messages: readonly { id?: string; role?: string; content?: readonly unknown[] }[],
): { hasFinishedCanvas: boolean; latestHsCode?: string; queuedBatchJob?: QueuedBatchRef } {
  for (let mIdx = messages.length - 1; mIdx >= 0; mIdx -= 1) {
    const msg = messages[mIdx];
    if (msg?.role !== 'assistant' || !Array.isArray(msg.content)) continue;
    let hasFinishedCanvas = false;
    let latestHsCode: string | undefined;
    let queuedBatchJob: QueuedBatchRef | undefined;

    for (const rawPart of msg.content) {
      const part = toRecord(rawPart);
      if (!part || part.type !== 'tool-call' || part.isError === true || part.isPreliminary === true) continue;
      const parsed = parseEveToolResult(part.result);
      if (parsed?.kind === 'batch_queued') {
        queuedBatchJob = {
          filingId: parsed.filingId,
          fileName: parsed.fileName,
          totalItems: parsed.totalItems,
        };
      }
      const res = toRecord(part.result);
      const env = toRecord(res?.envelope);
      const canvas = Array.isArray(env?.canvasComponents) ? env.canvasComponents : [];
      if (canvas.length > 0 || toRecord(res?.calculatorComponent)) {
        hasFinishedCanvas = true;
        for (const comp of canvas) {
          const code = toRecord(comp)?.hsCode;
          if (typeof code === 'string' && code.trim()) latestHsCode = code.trim();
        }
      }
    }
    return { hasFinishedCanvas, latestHsCode, queuedBatchJob };
  }
  return { hasFinishedCanvas: false };
}

/** Extracts live phase, running state, pending Canvas artifacts, and outcome from Eve messages. */
export function extractLiveRuntimeReportFromEve(
  messages: readonly { id?: string; role?: string; content?: readonly unknown[] }[],
  isRunning: boolean,
): LiveRuntimeReport {
  const outcome = inspectAssistantCanvasOutcome(messages);
  if (!isRunning) {
    return {
      isRunning: false,
      phaseLabel: '',
      pendingArtifacts: [],
      hasFinishedCanvas: outcome.hasFinishedCanvas,
      ...(outcome.latestHsCode ? { latestHsCode: outcome.latestHsCode } : {}),
      ...(outcome.queuedBatchJob ? { queuedBatchJob: outcome.queuedBatchJob } : {}),
    };
  }

  let latestPhase = 'Analizando consulta…';
  for (let mIdx = messages.length - 1; mIdx >= 0; mIdx -= 1) {
    const msg = messages[mIdx];
    if (msg?.role !== 'assistant' || !Array.isArray(msg.content)) continue;
    for (let idx = msg.content.length - 1; idx >= 0; idx -= 1) {
      const part = toRecord(msg.content[idx]);
      if (!part || part.type !== 'tool-call' || typeof part.toolName !== 'string' || part.isError === true) continue;
      const isPreliminary = part.isPreliminary === true;
      if (part.result !== undefined && !isPreliminary) continue;
      latestPhase = getEveToolActivity(part.toolName, false, part.args, isPreliminary ? readPreliminaryPhase(part.result) : undefined).label;
      break;
    }
    break;
  }

  return {
    isRunning: true,
    phaseLabel: latestPhase,
    pendingArtifacts: extractPendingCanvasArtifactsFromEve(messages, true),
    hasFinishedCanvas: false,
    ...(outcome.queuedBatchJob ? { queuedBatchJob: outcome.queuedBatchJob } : {}),
  };
}

/** Structural comparison preventing redundant pool state updates on text streaming deltas. */
export function areLiveRuntimeReportsEqual(a: LiveRuntimeReport, b: LiveRuntimeReport): boolean {
  return (
    a.isRunning === b.isRunning &&
    a.phaseLabel === b.phaseLabel &&
    a.hasFinishedCanvas === b.hasFinishedCanvas &&
    a.latestHsCode === b.latestHsCode &&
    a.queuedBatchJob?.filingId === b.queuedBatchJob?.filingId &&
    arePendingArtifactsEqual(a.pendingArtifacts, b.pendingArtifacts)
  );
}

/** Keeps the active slot and up to MAX_BACKGROUND_TASK_SLOTS oldest-evicted running slots. */
export function pruneInactiveTaskSlots(
  slots: readonly TaskSlot[],
  activeSlotKey: string,
  maxBackground = MAX_BACKGROUND_TASK_SLOTS,
): TaskSlot[] {
  const active = slots.find((s) => s.slotKey === activeSlotKey);
  const bgRunning = slots
    .filter((s) => s.slotKey !== activeSlotKey && s.isRunning)
    .sort((a, b) => a.startedAt - b.startedAt);
  const cappedBg = bgRunning.slice(Math.max(0, bgRunning.length - maxBackground));
  return active ? [...cappedBg, active] : cappedBg;
}

/** Merges active Eve slots and active Inngest batch uploads into a single task list. */
export function buildUnifiedLiveTasks(
  slots: readonly TaskSlot[],
  threads: readonly WorkspaceThread[],
  batchBanner: BatchBannerState | readonly BatchBannerState[] | null,
  activeThreadId: string | null,
): UnifiedLiveTask[] {
  const threadById = new Map(threads.map((t) => [t.id, t]));
  const tasks: UnifiedLiveTask[] = slots
    .filter((s) => s.isRunning)
    .map((s) => ({
      id: `eve:${s.slotKey}`,
      kind: 'eve',
      slotKey: s.slotKey,
      threadId: s.threadId,
      title: (s.threadId ? threadById.get(s.threadId)?.title : undefined) ?? s.title,
      phaseLabel: s.phaseLabel || 'En curso…',
    }));

  const banners = Array.isArray(batchBanner) ? batchBanner : batchBanner ? [batchBanner] : [];
  for (const banner of banners) {
    tasks.push({
      id: banner.filingId ? `batch:${banner.filingId}` : 'batch:upload',
      kind: 'batch',
      threadId: banner.threadId ?? activeThreadId,
      title: banner.fileName,
      phaseLabel: banner.progress?.label ?? 'Procesando manifiesto…',
      progressPct: banner.progress?.progressPct,
    });
  }
  return tasks;
}
