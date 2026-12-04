'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MessageSquare, Search, X } from 'lucide-react';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import { getThreadMeta } from '@/lib/workspace/thread-meta';
import { deriveThreadProcessSnapshot, groupThreadsForSidebar } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { HistoryStatusFilterBar, type SidebarStatusFilter } from '../atoms/HistoryStatusFilterBar';
import { ThreadHistoryRow } from '../atoms/ThreadHistoryRow';
import { GroupedHistoryBuckets } from './GroupedHistoryBuckets';

function focusAdjacentRow(container: HTMLDivElement | null, direction: 'ArrowDown' | 'ArrowUp'): boolean {
  const buttons = Array.from(container?.querySelectorAll<HTMLButtonElement>('[data-thread-row-btn]') ?? []);
  const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (idx === -1) return false;
  const next = direction === 'ArrowDown' ? buttons[idx + 1] : buttons[idx - 1];
  if (!next) return false;
  next.focus();
  return true;
}

export interface ThreadHistoryListProps {
  threads: readonly WorkspaceThread[];
  loading?: boolean;
  activeThreadId: string | null;
  liveTaskByThreadId?: ReadonlyMap<string, UnifiedLiveTask>;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onOpenProcessHub?: () => void;
  onSearchRemote?: (query: string) => void;
}

function matchThreadSearch(t: WorkspaceThread, cleanQuery: string): boolean {
  return (
    t.title.toLowerCase().includes(cleanQuery) ||
    (t.clientRef ?? '').toLowerCase().includes(cleanQuery) ||
    (getThreadMeta(t).headline ?? '').toLowerCase().includes(cleanQuery) ||
    t.messages.some((m) => m.text.toLowerCase().includes(cleanQuery))
  );
}

export function ThreadHistoryList({
  threads, loading = false, activeThreadId, liveTaskByThreadId,
  onSelectThread, onDeleteThread, onOpenProcessHub, onSearchRemote,
}: ThreadHistoryListProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SidebarStatusFilter>('all');
  const [quickOpen, setQuickOpen] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!onSearchRemote || !query.trim()) return;
    const t = window.setTimeout(() => onSearchRemote(query.trim()), 280);
    return () => window.clearTimeout(t);
  }, [onSearchRemote, query]);

  const statusCounts = useMemo(() => {
    let needsInput = 0;
    let inReview = 0;
    for (const t of threads) {
      const { operationalStatus } = deriveThreadProcessSnapshot(t);
      if (operationalStatus === 'needs_input') needsInput += 1;
      else if (operationalStatus === 'in_review') inReview += 1;
    }
    return { needsInput, inReview };
  }, [threads]);

  const activeFilter: SidebarStatusFilter =
    (statusFilter === 'needs_input' && statusCounts.needsInput === 0) ||
    (statusFilter === 'in_review' && statusCounts.inReview === 0)
      ? 'all'
      : statusFilter;

  const filteredThreads = useMemo(() => {
    if (activeFilter === 'all') return threads;
    return threads.filter((t) => deriveThreadProcessSnapshot(t).operationalStatus === activeFilter);
  }, [activeFilter, threads]);

  const runningThreads = useMemo(
    () => (liveTaskByThreadId?.size ? filteredThreads.filter((t) => liveTaskByThreadId.has(t.id)) : []),
    [filteredThreads, liveTaskByThreadId],
  );
  const nonRunningThreads = useMemo(() => {
    if (runningThreads.length === 0) return filteredThreads;
    const runningIds = new Set(runningThreads.map((t) => t.id));
    return filteredThreads.filter((t) => !runningIds.has(t.id));
  }, [filteredThreads, runningThreads]);
  const grouped = useMemo(() => groupThreadsForSidebar(nonRunningThreads), [nonRunningThreads]);
  const cleanQuery = query.trim().toLowerCase();
  const searchHits = useMemo(
    () => (cleanQuery ? filteredThreads.filter((t) => matchThreadSearch(t, cleanQuery)) : []),
    [cleanQuery, filteredThreads],
  );

  const handleListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (focusAdjacentRow(listRef.current, e.key)) {
      e.preventDefault();
    }
  };

  if (threads.length === 0 && loading) {
    return (
      <div role="status" aria-label="Cargando conversaciones" className="space-y-2 px-1 py-2">
        <span className="sr-only">Cargando conversaciones…</span>
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="animate-pulse rounded-card bg-surface-subtle px-2.5 py-2.5">
            <div className="h-2.5 w-20 rounded bg-border-subtle" />
            <div className="mt-1.5 h-3 w-4/5 rounded bg-border-subtle" />
          </div>
        ))}
      </div>
    );
  }
  if (threads.length === 0) {
    return (
      <div className="px-3 py-8 text-center">
        <MessageSquare className="mx-auto mb-2 h-5 w-5 text-ink-subtle" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-ink-muted">Tus clasificaciones aparecerán aquí para retomarlas cuando quieras.</p>
      </div>
    );
  }

  return (
    <div ref={listRef} onKeyDown={handleListKeyDown} className="space-y-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === 'Escape' && query) {
              e.preventDefault();
              setQuery('');
            }
          }}
          placeholder="Buscar SKU, HS o cliente…"
          aria-label="Buscar en historial"
          className="h-8 w-full rounded-full border border-border-subtle bg-surface-input pr-8 pl-8 text-[11px] text-ink-primary placeholder:text-ink-subtle transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Limpiar búsqueda"
            className="absolute inset-y-1 right-1 flex w-6 cursor-pointer items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <HistoryStatusFilterBar
        totalCount={threads.length}
        needsInputCount={statusCounts.needsInput}
        inReviewCount={statusCounts.inReview}
        activeFilter={activeFilter}
        onChangeFilter={setStatusFilter}
      />

      {cleanQuery ? (
        searchHits.length === 0 ? (
          <div className="px-2.5 py-4 text-center">
            <p className="text-xs text-ink-muted">No hay despachos para «{query.trim()}».</p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-2 inline-flex cursor-pointer items-center rounded-full border border-border-subtle bg-surface-panel px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              Limpiar búsqueda
            </button>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {searchHits.map((t) => (
              <ThreadHistoryRow key={t.id} thread={t} active={t.id === activeThreadId} liveTask={liveTaskByThreadId?.get(t.id)} onSelect={onSelectThread} onDelete={onDeleteThread} />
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
          onToggleQuick={() => setQuickOpen((p) => !p)}
          onSelectThread={onSelectThread}
          onDeleteThread={onDeleteThread}
          onOpenProcessHub={onOpenProcessHub}
        />
      )}
    </div>
  );
}
