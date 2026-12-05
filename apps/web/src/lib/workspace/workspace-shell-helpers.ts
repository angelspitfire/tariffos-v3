import type { A2UICanvasComponent } from '@tariffos/shared-types';
import { extractThreadArtifacts } from './artifact-versions';
import { createReadOnlyDemoThread } from './demo-readonly-thread';
import { getLatestCanvasComponents } from './thread-mutations';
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

/** Resolves read-only demo fallback thread without computing full Canvas artifacts. */
export function resolveVisibleThreads(
  threads: readonly WorkspaceThread[],
  activeThread: WorkspaceThread | null,
  readOnlyReason: string | null,
) {
  const demoThread = createReadOnlyDemoThread();
  const showDemoFallback = Boolean(readOnlyReason) && threads.length === 0;
  return {
    demoThread,
    showDemoFallback,
    visibleThreads: showDemoFallback ? [demoThread] : threads,
    visibleActiveThread: showDemoFallback ? demoThread : activeThread,
  };
}

/** Derives visible Canvas components, artifact history, and mobile labels for WorkspaceSplitShell. */
export function deriveWorkspaceShellView(params: {
  demoThread: WorkspaceThread;
  showDemoFallback: boolean;
  visibleActiveThread: WorkspaceThread | null;
  pendingAttachmentsCount: number;
  pendingArtifacts: readonly PendingCanvasArtifact[];
}) {
  const visibleCanvasComponents = params.showDemoFallback
    ? (params.demoThread.messages[1]?.envelope?.canvasComponents ?? [])
    : getLatestCanvasComponents(params.visibleActiveThread, null);
  const threadArtifacts = extractThreadArtifacts(
    params.visibleActiveThread?.messages ?? EMPTY_WORKSPACE_MESSAGES,
  );
  const messageAttachmentCount =
    params.visibleActiveThread?.messages.reduce((acc, m) => acc + (m.attachments?.length ?? 0), 0) ?? 0;
  const filesCount = params.pendingAttachmentsCount + messageAttachmentCount;
  const hasCanvas = visibleCanvasComponents.length > 0 || params.pendingArtifacts.length > 0;
  const isBatchCanvas =
    visibleCanvasComponents.some((c) => c.type === 'batch_manifest') ||
    params.pendingArtifacts.some((p) => p.kind === 'batch_manifest');

  return {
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

function findConsigneeInComponents(components: readonly A2UICanvasComponent[]): string | null {
  for (const c of components) {
    if (c.type === 'batch_manifest' && c.consignee?.trim()) return c.consignee.trim();
  }
  return null;
}

/** Extracts the most recent non-empty consignee from active Canvas or thread messages. */
export function resolveThreadConsignee(
  thread: WorkspaceThread | null,
  activeComponents: readonly A2UICanvasComponent[],
): string | null {
  const fromCanvas = findConsigneeInComponents(activeComponents);
  if (fromCanvas) return fromCanvas;
  if (!thread) return null;
  for (let i = thread.messages.length - 1; i >= 0; i--) {
    const env = thread.messages[i]?.envelope;
    if (!env) continue;
    const canvasMatch = findConsigneeInComponents(env.canvasComponents);
    if (canvasMatch) return canvasMatch;
    for (const inline of env.inlineComponents) {
      if (inline.type === 'document_summary' && inline.consignee?.trim()) {
        return inline.consignee.trim();
      }
    }
  }
  return null;
}
