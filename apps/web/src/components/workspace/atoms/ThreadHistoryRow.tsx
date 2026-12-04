'use client';

import { useEffect, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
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
  needs_input: 'bg-amber-500',
  processing: 'bg-accent-brand',
  in_review: 'bg-amber-500',
  approved: 'bg-emerald-500',
  archived: 'bg-ink-subtle',
};

interface DeleteThreadButtonProps {
  title: string;
  active: boolean;
  onConfirmDelete: () => void;
}

function DeleteThreadButton({ title, active, onConfirmDelete }: DeleteThreadButtonProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDelete]);

  const idleVisibility = active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100';

  return (
    <button
      type="button"
      onClick={() => {
        if (confirmDelete) {
          setConfirmDelete(false);
          onConfirmDelete();
        } else {
          setConfirmDelete(true);
        }
      }}
      onBlur={() => setConfirmDelete(false)}
      title={confirmDelete ? 'Confirmar eliminación' : 'Eliminar sesión'}
      aria-label={confirmDelete ? `Confirmar eliminar sesión ${title}` : `Eliminar sesión ${title}`}
      className={`absolute top-1.5 right-1.5 flex h-6 cursor-pointer items-center justify-center rounded-md transition-opacity focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
        confirmDelete
          ? 'w-auto gap-1 bg-rose-600 px-1.5 text-[10px] font-semibold text-white opacity-100'
          : `w-6 text-ink-subtle hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 [@media(hover:none)]:opacity-100 ${idleVisibility}`
      }`}
    >
      {confirmDelete ? (
        <>
          <Check className="h-3 w-3" aria-hidden="true" />
          <span>Borrar</span>
        </>
      ) : (
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

/** Single sidebar history item displaying operational status, intent badge, or live background activity. */
export function ThreadHistoryRow({ thread, active, liveTask, onSelect, onDelete }: ThreadHistoryRowProps) {
  const { headline, timeLabel } = getThreadMeta(thread);
  const { operationalStatus } = deriveThreadProcessSnapshot(thread);
  const intent = resolveTaskIntentBadge(thread);
  const showIntent = !liveTask && headline !== intent.label;
  const subtext = liveTask ? liveTask.phaseLabel : thread.clientRef;

  return (
    <li className="group relative">
      <button
        type="button"
        data-thread-row-btn="true"
        onClick={() => onSelect(thread.id)}
        aria-current={active ? 'true' : undefined}
        className={`w-full cursor-pointer rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
          active
            ? 'border-accent-border/45 bg-accent-soft/75 text-ink-primary'
            : 'border-transparent text-ink-secondary hover:bg-surface-hover'
        }`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-ink-primary">{thread.title}</span>
          <span
            className={`shrink-0 font-mono text-[10px] text-ink-subtle tabular-nums transition-opacity ${
              active ? 'opacity-0' : 'group-hover:opacity-0 group-focus-within:opacity-0'
            }`}
          >
            {typeof liveTask?.progressPct === 'number' ? `${Math.round(liveTask.progressPct)}%` : timeLabel}
          </span>
        </span>
        <span className="mt-1 flex items-center justify-between gap-1.5 font-mono text-[11px] tabular-nums">
          <span className={`inline-flex min-w-0 items-center gap-1.5 font-medium ${active || liveTask ? 'text-accent-ink' : 'text-ink-muted'}`}>
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${liveTask ? 'bg-accent-brand tos-live-dot' : DOT_CLASS[operationalStatus]}`}
              aria-hidden="true"
            />
            <span className="truncate">{liveTask ? 'Generando' : headline}</span>
          </span>
          {showIntent ? (
            <span className="shrink-0 rounded-full bg-surface-subtle px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-ink-subtle uppercase">
              {intent.label}
            </span>
          ) : null}
        </span>
        {subtext ? (
          <span className={`mt-0.5 block truncate text-[10px] ${liveTask ? 'font-medium text-accent-ink' : 'text-ink-muted'}`}>
            {subtext}
          </span>
        ) : null}
      </button>
      <DeleteThreadButton title={thread.title} active={active} onConfirmDelete={() => onDelete(thread.id)} />
    </li>
  );
}
