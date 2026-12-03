'use client';

import { Trash2 } from 'lucide-react';
import type { OperationalStatus } from '@tariffos/shared-types';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import { resolveTaskIntentBadge } from '@/lib/workspace/task-intent';
import { getThreadMeta } from '@/lib/workspace/thread-meta';
import { deriveThreadProcessSnapshot } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';

export interface ThreadHistoryRowProps {
  thread: WorkspaceThread;
  active: boolean;
  liveTask?: UnifiedLiveTask;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

const DOT_CLASS: Record<OperationalStatus, string> = {
  needs_input: 'bg-rose-500',
  processing: 'bg-sky-500',
  in_review: 'bg-amber-500',
  approved: 'bg-emerald-500',
  archived: 'bg-ink-subtle',
};

/** Single sidebar history item displaying operational status, intent badge, or live background activity. */
export function ThreadHistoryRow({ thread, active, liveTask, onSelect, onDelete }: ThreadHistoryRowProps) {
  const { headline, timeLabel } = getThreadMeta(thread);
  const { operationalStatus } = deriveThreadProcessSnapshot(thread);
  const intent = resolveTaskIntentBadge(thread);
  const showIntent = !liveTask && headline !== intent.label;

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => onSelect(thread.id)}
        aria-current={active ? 'true' : undefined}
        className={`w-full cursor-pointer rounded-xl border px-2.5 py-2 pr-8 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
          active
            ? 'border-accent-border/45 bg-accent-soft/75 text-ink-primary'
            : 'border-transparent text-ink-secondary hover:bg-surface-hover'
        }`}
      >
        <span className="flex items-center justify-between gap-1.5">
          <span className="truncate text-xs font-semibold text-ink-primary">{thread.title}</span>
          <span className="shrink-0 font-mono text-[10px] text-ink-subtle tabular-nums">
            {typeof liveTask?.progressPct === 'number' ? `${Math.round(liveTask.progressPct)}%` : timeLabel}
          </span>
        </span>
        <span className="mt-1 flex items-center justify-between gap-1.5 font-mono text-[11px] tabular-nums">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-accent-ink">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${liveTask ? 'bg-accent-brand tos-live-dot' : DOT_CLASS[operationalStatus]}`}
              aria-hidden="true"
            />
            <span className="truncate">{liveTask ? 'En curso' : (headline ?? intent.label)}</span>
          </span>
          {showIntent ? (
            <span className="shrink-0 rounded-md bg-surface-muted px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink-muted">
              {intent.label}
            </span>
          ) : null}
        </span>
        {liveTask ? (
          <span className="mt-0.5 block truncate text-[10px] font-medium text-accent-ink">{liveTask.phaseLabel}</span>
        ) : thread.clientRef ? (
          <span className="mt-0.5 block truncate text-[10px] text-ink-muted">{thread.clientRef}</span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={() => onDelete(thread.id)}
        aria-label={`Eliminar sesión ${thread.title}`}
        className="absolute top-2 right-1.5 cursor-pointer rounded-md p-1 text-ink-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:text-rose-600 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none dark:hover:text-rose-400"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </li>
  );
}
