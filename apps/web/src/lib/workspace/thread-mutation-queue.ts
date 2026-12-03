import type { ThreadMetadataPatch } from './persistence-port';
import type { WorkspaceThread } from './types';

/** Applies explicit metadata fields without polluting WorkspaceThread with server audit keys. */
export function applyThreadMetadataPatch(
  thread: WorkspaceThread,
  patch: ThreadMetadataPatch,
  updatedAt: string,
): WorkspaceThread {
  return {
    ...thread,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.processKind !== undefined ? { processKind: patch.processKind } : {}),
    ...(patch.operationalStatus !== undefined ? { operationalStatus: patch.operationalStatus } : {}),
    ...(patch.clientRef !== undefined ? { clientRef: patch.clientRef } : {}),
    ...(patch.assignedToUserId !== undefined ? { assignedToUserId: patch.assignedToUserId } : {}),
    updatedAt,
  };
}

/** Per-thread FIFO serial queue + debounced save registry preventing PUT/PATCH/DELETE races. */
export class ThreadMutationQueue {
  private readonly queues = new Map<string, Promise<void>>();
  private readonly pendingSaves = new Map<
    string,
    { timer: ReturnType<typeof setTimeout>; thread: WorkspaceThread }
  >();

  enqueue(threadId: string, op: () => Promise<void>): Promise<void> {
    const prev = this.queues.get(threadId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(op);
    const tracked = next.catch(() => undefined).finally(() => {
      if (this.queues.get(threadId) === tracked) this.queues.delete(threadId);
    });
    this.queues.set(threadId, tracked);
    return next;
  }

  scheduleDebouncedSave(
    thread: WorkspaceThread,
    delayMs: number,
    onFlush: (latestThread: WorkspaceThread) => Promise<void>,
  ): void {
    this.takePendingSave(thread.id);
    const timer = setTimeout(() => {
      const pending = this.pendingSaves.get(thread.id);
      this.pendingSaves.delete(thread.id);
      if (pending) void this.enqueue(thread.id, () => onFlush(pending.thread));
    }, delayMs);
    this.pendingSaves.set(thread.id, { timer, thread });
  }

  takePendingSave(threadId: string): { thread: WorkspaceThread } | null {
    const prev = this.pendingSaves.get(threadId);
    if (!prev) return null;
    clearTimeout(prev.timer);
    this.pendingSaves.delete(threadId);
    return { thread: prev.thread };
  }

  clearAll(): void {
    for (const entry of this.pendingSaves.values()) clearTimeout(entry.timer);
    this.pendingSaves.clear();
  }
}
