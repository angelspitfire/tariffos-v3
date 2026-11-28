'use client';

import { ArrowUpRight, Inbox } from 'lucide-react';
import type { AgencyRole, OperationalStatus } from '@tariffos/shared-types';
import { computeMyQueueThreads, resolveTaskIntentBadge } from '@/lib/workspace/task-intent';
import { deriveThreadProcessSnapshot } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';

export interface EmptyStateQueueConfig {
  threads: readonly WorkspaceThread[];
  agencyRole?: AgencyRole;
  currentUserId?: string;
  onSelectThread: (threadId: string) => void;
  onOpenProcessHub: () => void;
}

const DOT_CLASS: Record<OperationalStatus, string> = {
  needs_input: 'bg-rose-500',
  processing: 'bg-sky-500',
  in_review: 'bg-amber-500',
  approved: 'bg-emerald-500',
  archived: 'bg-ink-subtle',
};

/** Compact operational queue surfaced on the initial workspace screen when actionable tasks exist. */
export function EmptyStateQueueStrip({
  threads,
  agencyRole = 'OWNER',
  currentUserId,
  onSelectThread,
  onOpenProcessHub,
}: EmptyStateQueueConfig) {
  const myQueue = computeMyQueueThreads(threads, { role: agencyRole, currentUserId });
  const prioritized =
    myQueue.length > 0
      ? myQueue
      : threads.filter((t) => {
          const snap = deriveThreadProcessSnapshot(t);
          return (
            snap.processKind !== 'quick_lookup' &&
            snap.operationalStatus !== 'archived' &&
            snap.operationalStatus !== 'approved'
          );
        });

  if (prioritized.length === 0) return null;
  const topItems = prioritized.slice(0, 3);

  return (
    <section
      aria-label="Tu cola operativa"
      className="tos-rise rounded-surface border border-border-subtle bg-surface-panel/90 p-3.5 shadow-2xs"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
          <Inbox className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
          <span>Tu cola operativa</span>
          <span className="rounded-full bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent-ink tabular-nums">
            {prioritized.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenProcessHub}
          className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium text-accent-ink transition-colors hover:bg-accent-soft/60 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          Ver todo en Procesos
        </button>
      </div>

      <ul className="divide-y divide-border-hairline">
        {topItems.map((thread) => {
          const snap = deriveThreadProcessSnapshot(thread);
          const intent = resolveTaskIntentBadge(thread);
          return (
            <li key={thread.id}>
              <button
                type="button"
                onClick={() => onSelectThread(thread.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-field px-2 py-2 text-left transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${DOT_CLASS[snap.operationalStatus]}`} aria-hidden="true" />
                  <span className="shrink-0 rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                    {intent.label}
                  </span>
                  <span className="truncate text-xs font-medium text-ink-primary">{thread.title}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-[11px] text-ink-muted">
                  {thread.clientRef ? <span className="hidden max-w-36 truncate sm:inline">{thread.clientRef}</span> : null}
                  {snap.primaryHsCode ? (
                    <span className="font-mono text-[10px] font-semibold text-accent-ink tabular-nums">{snap.primaryHsCode}</span>
                  ) : null}
                  <ArrowUpRight className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
