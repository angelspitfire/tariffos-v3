import type { CanvasArtifactKind } from './canvas-artifacts';
import { arePendingArtifactsEqual, type PendingCanvasArtifact } from './canvas-streaming';
import { projectEveMessageContent, type EveMessageStructuralProjection } from './eve-turn-projection';
import type { WorkspaceThread } from './types';
import type { BatchBannerState } from './use-batch-job';

export const MAX_BACKGROUND_TASK_SLOTS = 4;
const EVE_THREAD_PREFIX = 'thread-eve-';

/** Mints a canonical synthetic thread ID for an Eve conversation or slot. */
export function createEveSyntheticThreadId(seed: string | number): string {
  return `${EVE_THREAD_PREFIX}${seed}`;
}

/** Resolves the workspace thread ID targeted by a coordinator slot callback. */
export function resolveSlotTargetThreadId(params: {
  slotThreadId: string | null;
  activeThreadId: string | null;
  slotKey: string;
  activeSlotKey: string;
  fallbackToActiveThread?: boolean;
}): string | undefined {
  if (params.slotThreadId) return params.slotThreadId;
  if (params.slotKey !== params.activeSlotKey) return createEveSyntheticThreadId(params.slotKey);
  if (params.fallbackToActiveThread && params.activeThreadId) return params.activeThreadId;
  return undefined;
}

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

/** Builds a `LiveRuntimeReport` directly from cached single-pass Eve projections. */
export function buildLiveRuntimeReportFromProjection(params: {
  isRunning: boolean;
  lastAssistantProjection: EveMessageStructuralProjection | null;
  pendingArtifacts: PendingCanvasArtifact[];
}): LiveRuntimeReport {
  const outcome = params.lastAssistantProjection;
  if (!params.isRunning) {
    return {
      isRunning: false,
      phaseLabel: '',
      pendingArtifacts: [],
      hasFinishedCanvas: outcome?.hasFinishedCanvas ?? false,
      ...(outcome?.latestHsCode ? { latestHsCode: outcome.latestHsCode } : {}),
      ...(outcome?.queuedBatchJob ? { queuedBatchJob: outcome.queuedBatchJob } : {}),
    };
  }
  return {
    isRunning: true,
    phaseLabel: outcome?.latestRunningPhaseLabel ?? 'Analizando consulta…',
    pendingArtifacts: params.pendingArtifacts,
    hasFinishedCanvas: false,
    ...(outcome?.queuedBatchJob ? { queuedBatchJob: outcome.queuedBatchJob } : {}),
  };
}

/** Extracts live phase, running state, pending Canvas artifacts, and outcome from Eve messages. */
export function extractLiveRuntimeReportFromEve(
  messages: readonly { id?: string; role?: string; content?: readonly unknown[] }[],
  isRunning: boolean,
): LiveRuntimeReport {
  const pendingByKind = new Map<CanvasArtifactKind, PendingCanvasArtifact>();
  let lastAssistantProjection: EveMessageStructuralProjection | null = null;

  for (const msg of messages) {
    if (msg?.role !== 'assistant' || !Array.isArray(msg.content)) continue;
    const projected = projectEveMessageContent(msg.content);
    lastAssistantProjection = projected;
    if (isRunning) {
      for (const [kind, artifact] of projected.pendingArtifactsByKind) pendingByKind.set(kind, artifact);
    }
  }

  return buildLiveRuntimeReportFromProjection({
    isRunning,
    lastAssistantProjection,
    pendingArtifacts: isRunning ? Array.from(pendingByKind.values()) : [],
  });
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
