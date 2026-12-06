'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import type { groupThreadsForSidebar } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { ThreadHistoryRow } from '../atoms/ThreadHistoryRow';

export function GroupedHistoryBuckets({
  runningThreads,
  grouped,
  activeThreadId,
  liveTaskByThreadId,
  quickOpen,
  onToggleQuick,
  onSelectThread,
  onDeleteThread,
  onOpenProcessHub,
}: {
  runningThreads: readonly WorkspaceThread[];
  grouped: ReturnType<typeof groupThreadsForSidebar>;
  activeThreadId: string | null;
  liveTaskByThreadId?: ReadonlyMap<string, UnifiedLiveTask>;
  quickOpen: boolean;
  onToggleQuick: () => void;
  onSelectThread: (id: string) => void;
  onDeleteThread: (id: string) => void;
  onOpenProcessHub?: () => void;
}) {
  const [sealedOpen, setSealedOpen] = useState(false);
  const sections = [
    { label: 'Hoy', items: grouped.buckets.today },
    { label: 'Ayer', items: grouped.buckets.yesterday },
    { label: 'Anteriores', items: grouped.buckets.older },
  ].filter((s) => s.items.length > 0);

  return (
    <>
      {runningThreads.length > 0 ? (
        <div>
          <p className="px-2 pb-1 text-[10px] font-semibold tracking-wide text-accent-ink uppercase">En ejecución</p>
          <ul className="space-y-0.5">
            {runningThreads.map((t) => (
              <ThreadHistoryRow key={t.id} thread={t} active={t.id === activeThreadId} liveTask={liveTaskByThreadId?.get(t.id)} onSelect={onSelectThread} onDelete={onDeleteThread} />
            ))}
          </ul>
        </div>
      ) : null}

      {sections.length > 0 ? (
        <div className="space-y-3">
          {sections.map((section) => (
            <div key={section.label}>
              <p className="flex items-center justify-between px-2 pb-1 text-[10px] font-semibold tracking-wide text-ink-subtle uppercase">
                <span>{section.label}</span>
                <span className="font-mono tabular-nums">{section.items.length}</span>
              </p>
              <ul className="space-y-0.5">
                {section.items.map((t) => (
                  <ThreadHistoryRow key={t.id} thread={t} active={t.id === activeThreadId} onSelect={onSelectThread} onDelete={onDeleteThread} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : runningThreads.length === 0 ? (
        <p className="px-2 py-3 text-center text-[11px] text-ink-muted">Sin procesos activos en curso.</p>
      ) : null}

      {grouped.recentQuickLookups.length > 0 ? (
        <div className="border-t border-border-hairline pt-2">
          <button
            type="button"
            aria-expanded={quickOpen}
            onClick={onToggleQuick}
            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <span className="inline-flex items-center gap-1">
              {quickOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Consultas rápidas
            </span>
            <span className="font-mono text-[10px] tabular-nums">{grouped.recentQuickLookups.length}</span>
          </button>
          {quickOpen ? (
            <ul className="mt-1 space-y-0.5">
              {grouped.recentQuickLookups.map((t) => (
                <ThreadHistoryRow key={t.id} thread={t} active={t.id === activeThreadId} onSelect={onSelectThread} onDelete={onDeleteThread} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {(grouped.recentSealed?.length ?? 0) > 0 ? (
        <div className="border-t border-border-hairline pt-2">
          <button
            type="button"
            aria-expanded={sealedOpen}
            onClick={() => setSealedOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <span className="inline-flex items-center gap-1">
              {sealedOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Sellados recientes
            </span>
            <span className="font-mono text-[10px] tabular-nums">{grouped.recentSealed.length}</span>
          </button>
          {sealedOpen ? (
            <ul className="mt-1 space-y-0.5">
              {grouped.recentSealed.map((t) => (
                <ThreadHistoryRow key={t.id} thread={t} active={t.id === activeThreadId} liveTask={liveTaskByThreadId?.get(t.id)} onSelect={onSelectThread} onDelete={onDeleteThread} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {grouped.sealedCount > 0 && onOpenProcessHub ? (
        <button
          type="button"
          onClick={onOpenProcessHub}
          className="w-full cursor-pointer rounded-xl px-2.5 py-1.5 text-center text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          Ver {grouped.sealedCount} {grouped.sealedCount === 1 ? 'sellado' : 'sellados'} en Procesos →
        </button>
      ) : null}
    </>
  );
}
