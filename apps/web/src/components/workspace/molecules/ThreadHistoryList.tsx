'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MessageSquare, Search, X } from 'lucide-react';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import { countVisibleSidebarStatuses } from '@/lib/workspace/sidebar-history-status';
import type { WorkspaceThread } from '@/lib/workspace/types';
import type { SidebarStatusFilter } from '../atoms/HistoryStatusFilterBar';
import { ThreadHistoryResults } from './ThreadHistoryResults';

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

  const statusCounts = useMemo(
    () => countVisibleSidebarStatuses(threads, new Set(liveTaskByThreadId?.keys() ?? [])),
    [liveTaskByThreadId, threads],
  );
  const activeFilter: SidebarStatusFilter =
    (statusFilter === 'needs_input' && statusCounts.needsInput === 0) ||
    (statusFilter === 'in_review' && statusCounts.inReview === 0)
      ? 'all'
      : statusFilter;

  useEffect(() => {
    if (
      (statusFilter === 'needs_input' && statusCounts.needsInput === 0) ||
      (statusFilter === 'in_review' && statusCounts.inReview === 0)
    ) {
      setStatusFilter('all');
    }
  }, [statusCounts, statusFilter]);

  const cleanQuery = query.trim().toLowerCase();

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

      <ThreadHistoryResults
        threads={threads}
        activeThreadId={activeThreadId}
        liveTaskByThreadId={liveTaskByThreadId}
        cleanQuery={cleanQuery}
        query={query}
        statusCounts={statusCounts}
        activeFilter={activeFilter}
        quickOpen={quickOpen}
        onToggleQuick={() => setQuickOpen((p) => !p)}
        onClearSearch={() => setQuery('')}
        onChangeFilter={setStatusFilter}
        onSelectThread={onSelectThread}
        onDeleteThread={onDeleteThread}
        onOpenProcessHub={onOpenProcessHub}
      />
    </div>
  );
}
