import type { A2UICanvasComponent } from '@tariffos/shared-types';
import { extractThreadArtifacts } from './artifact-versions';
import { createReadOnlyDemoThread } from './demo-readonly-thread';
import type { BatchBannerState } from './use-batch-job';
import type { PendingCanvasArtifact } from './canvas-streaming';
import type { WorkspaceMessage, WorkspaceThread } from './types';

export const EMPTY_WORKSPACE_MESSAGES: readonly WorkspaceMessage[] = [];

/** Finds the first thread with an active, non-failed batch job lacking a settled message. */
export function findPendingBatchJobThread(
  threads: readonly WorkspaceThread[],
): WorkspaceThread | undefined {
  return threads.find(
    (t) =>
      t.activeBatchJob &&
      t.activeBatchJob.status !== 'Failed' &&
      !(t.messagesLoaded && t.messages.some((m) => m.id === `msg-batch-${t.activeBatchJob!.filingId}`)),
  );
}

/** Finds the latest dossier envelope components for exporting a thread's PDF. */
export function findDossierComponentsForThread(
  threads: readonly WorkspaceThread[],
  threadId: string,
): A2UICanvasComponent[] | null {
  const thread = threads.find((x) => x.id === threadId);
  const msg = [...(thread?.messages ?? [])]
    .reverse()
    .find((x) => x.envelope?.canvasComponents.some((c) => c.type === 'dossier'));
  return msg?.envelope ? [...msg.envelope.canvasComponents] : null;
}

/** Checks whether the active thread already materialized a completed batch message. */
export function hasCompletedBatchMessage(
  threads: readonly WorkspaceThread[],
  filingId: string,
): boolean {
  return threads.some((t) => t.messages.some((m) => m.id === `msg-batch-${filingId}`));
}

/** Derives read-only fallback thread, active messages, canvas flags, and counts for WorkspaceSplitShell. */
export function deriveWorkspaceShellView(params: {
  threads: readonly WorkspaceThread[];
  activeThread: WorkspaceThread | null;
  canvasComponents: readonly A2UICanvasComponent[];
  pendingAttachmentsCount: number;
  pendingArtifacts: readonly PendingCanvasArtifact[];
  readOnlyReason: string | null;
}) {
  const demoThread = createReadOnlyDemoThread();
  const showDemoFallback = Boolean(params.readOnlyReason) && params.threads.length === 0;
  const visibleThreads = showDemoFallback ? [demoThread] : params.threads;
  const visibleActiveThread = showDemoFallback ? demoThread : params.activeThread;
  const visibleCanvasComponents = showDemoFallback
    ? (demoThread.messages[1]?.envelope?.canvasComponents ?? [])
    : params.canvasComponents;
  const threadArtifacts = extractThreadArtifacts(
    visibleActiveThread?.messages ?? EMPTY_WORKSPACE_MESSAGES,
  );
  const messageAttachmentCount =
    visibleActiveThread?.messages.reduce((acc, m) => acc + (m.attachments?.length ?? 0), 0) ?? 0;
  const filesCount = params.pendingAttachmentsCount + messageAttachmentCount;
  const hasCanvas = visibleCanvasComponents.length > 0 || params.pendingArtifacts.length > 0;
  const isBatchCanvas =
    visibleCanvasComponents.some((c) => c.type === 'batch_manifest') ||
    params.pendingArtifacts.some((p) => p.kind === 'batch_manifest');

  return {
    demoThread,
    showDemoFallback,
    visibleThreads,
    visibleActiveThread,
    visibleCanvasComponents,
    threadArtifacts,
    filesCount,
    hasCanvas,
    mobileCanvasLabel: (isBatchCanvas ? 'Lote' : 'Dictamen') as 'Lote' | 'Dictamen',
  };
}

/** Checks whether the inline batch banner belongs to the currently visible thread. */
export function shouldShowInlineBatchBanner(
  bannerState: BatchBannerState | null,
  activeThreadId?: string,
): boolean {
  if (!bannerState) return false;
  return !bannerState.threadId || bannerState.threadId === activeThreadId;
}
