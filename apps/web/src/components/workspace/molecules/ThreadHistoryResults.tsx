'use client';

import { useMemo } from 'react';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import { matchThreadSearch } from '@/lib/workspace/thread-history-search';
import { deriveThreadProcessSnapshot, groupThreadsForSidebar } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { HistoryStatusFilterBar, type SidebarStatusFilter } from '../atoms/HistoryStatusFilterBar';
import { ThreadHistoryRow } from '../atoms/ThreadHistoryRow';
import { GroupedHistoryBuckets } from './GroupedHistoryBuckets';

export function ThreadHistoryResults({
  threads,
  activeThreadId,
  liveTaskByThreadId,
  cleanQuery,
  query,
  statusCounts,
  activeFilter,
  quickOpen,
  onToggleQuick,
  onClearSearch,
  onChangeFilter,
  onSelectThread,
  onDeleteThread,
  onOpenProcessHub,
}: {
  threads: readonly WorkspaceThread[];
  activeThreadId: string | null;
  liveTaskByThreadId?: ReadonlyMap<string, UnifiedLiveTask>;
  cleanQuery: string;
  query: string;
  statusCounts: { needsInput: number; inReview: number };
  activeFilter: SidebarStatusFilter;
  quickOpen: boolean;
  onToggleQuick: () => void;
  onClearSearch: () => void;
  onChangeFilter: (filter: SidebarStatusFilter) => void;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onOpenProcessHub?: () => void;
}) {
  const filteredThreads = useMemo(() => {
    if (activeFilter === 'all') return threads;
    return threads.filter((thread) => deriveThreadProcessSnapshot(thread).operationalStatus === activeFilter);
  }, [activeFilter, threads]);
  const runningThreads = useMemo(
    () => (liveTaskByThreadId?.size ? filteredThreads.filter((thread) => liveTaskByThreadId.has(thread.id)) : []),
    [filteredThreads, liveTaskByThreadId],
  );
  const nonRunningThreads = useMemo(() => {
    if (runningThreads.length === 0) return filteredThreads;
    const runningIds = new Set(runningThreads.map((thread) => thread.id));
    return filteredThreads.filter((thread) => !runningIds.has(thread.id));
  }, [filteredThreads, runningThreads]);
  const grouped = useMemo(() => groupThreadsForSidebar(nonRunningThreads), [nonRunningThreads]);
  const searchHits = useMemo(
    () => (cleanQuery ? filteredThreads.filter((thread) => matchThreadSearch(thread, cleanQuery)) : []),
    [cleanQuery, filteredThreads],
  );

  const showStatusFilters =
    statusCounts.needsInput > 0 || statusCounts.inReview > 0 || activeFilter !== 'all' || threads.length > 4;

  return (
    <>
      {showStatusFilters ? (
        <HistoryStatusFilterBar
          totalCount={threads.length}
          needsInputCount={statusCounts.needsInput}
          inReviewCount={statusCounts.inReview}
          activeFilter={activeFilter}
          onChangeFilter={onChangeFilter}
        />
      ) : null}
      {cleanQuery ? (
        searchHits.length === 0 ? (
          <div className="px-2.5 py-4 text-center">
            <p className="text-xs text-ink-muted">No hay despachos para «{query.trim()}».</p>
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-2 inline-flex cursor-pointer items-center rounded-full border border-border-subtle bg-surface-panel px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              Limpiar búsqueda
            </button>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {searchHits.map((thread) => (
              <ThreadHistoryRow
                key={thread.id}
                thread={thread}
                active={thread.id === activeThreadId}
                liveTask={liveTaskByThreadId?.get(thread.id)}
                onSelect={onSelectThread}
                onDelete={onDeleteThread}
              />
            ))}
          </ul>
        )
      ) : (
        <GroupedHistoryBuckets
          runningThreads={runningThreads}
          grouped={grouped}
          activeThreadId={activeThreadId}
          liveTaskByThreadId={liveTaskByThreadId}
          quickOpen={quickOpen}
          onToggleQuick={onToggleQuick}
          onSelectThread={onSelectThread}
          onDeleteThread={onDeleteThread}
          onOpenProcessHub={onOpenProcessHub}
        />
      )}
    </>
  );
}
