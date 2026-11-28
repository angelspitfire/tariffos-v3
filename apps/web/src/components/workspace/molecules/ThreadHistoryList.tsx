'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, MessageSquare, Search, X } from 'lucide-react';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import { getThreadMeta } from '@/lib/workspace/thread-meta';
import { groupThreadsForSidebar } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { ThreadHistoryRow } from '../atoms/ThreadHistoryRow';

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
  const [quickOpen, setQuickOpen] = useState(false);

  useEffect(() => {
    if (!onSearchRemote || !query.trim()) return;
    const t = window.setTimeout(() => onSearchRemote(query.trim()), 280);
    return () => window.clearTimeout(t);
  }, [onSearchRemote, query]);

  const runningThreads = useMemo(
    () => (liveTaskByThreadId?.size ? threads.filter((t) => liveTaskByThreadId.has(t.id)) : []),
    [liveTaskByThreadId, threads],
  );
  const runningIds = useMemo(() => new Set(runningThreads.map((t) => t.id)), [runningThreads]);
  const nonRunningThreads = useMemo(
    () => (runningIds.size === 0 ? threads : threads.filter((t) => !runningIds.has(t.id))),
    [runningIds, threads],
  );

  const grouped = useMemo(() => groupThreadsForSidebar(nonRunningThreads), [nonRunningThreads]);
  const cleanQuery = query.trim().toLowerCase();
  const searchHits = useMemo(() => {
    if (!cleanQuery) return [];
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(cleanQuery) ||
        (t.clientRef ?? '').toLowerCase().includes(cleanQuery) ||
        (getThreadMeta(t).headline ?? '').toLowerCase().includes(cleanQuery) ||
        t.messages.some((m) => m.text.toLowerCase().includes(cleanQuery)),
    );
  }, [cleanQuery, threads]);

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

  const sections = [
    { label: 'Hoy', items: grouped.buckets.today },
    { label: 'Ayer', items: grouped.buckets.yesterday },
    { label: 'Anteriores', items: grouped.buckets.older },
  ].filter((s) => s.items.length > 0);

  return (
    <div className="space-y-2">
      <div className="relative pb-1">
        <Search className="pointer-events-none absolute top-[9px] left-3 h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar SKU, HS o cliente…"
          aria-label="Buscar en historial"
          className="h-8 w-full rounded-full border border-border-subtle bg-surface-input pr-7 pl-8 text-[11px] text-ink-primary placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        />
        {query ? (
          <button type="button" onClick={() => setQuery('')} aria-label="Limpiar búsqueda" className="absolute top-[9px] right-2.5 cursor-pointer rounded text-ink-subtle hover:text-ink-primary">
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {cleanQuery ? (
        searchHits.length === 0 ? (
          <p className="px-2.5 py-4 text-center text-xs text-ink-muted">No hay despachos para «{query.trim()}».</p>
        ) : (
          <ul className="space-y-0.5">
            {searchHits.map((t) => (
              <ThreadHistoryRow
                key={t.id} thread={t} active={t.id === activeThreadId}
                liveTask={liveTaskByThreadId?.get(t.id)} onSelect={onSelectThread} onDelete={onDeleteThread}
              />
            ))}
          </ul>
        )
      ) : (
        <>
          {runningThreads.length > 0 ? (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold tracking-wide text-accent-ink uppercase">En ejecución</p>
              <ul className="space-y-0.5">
                {runningThreads.map((t) => (
                  <ThreadHistoryRow
                    key={t.id} thread={t} active={t.id === activeThreadId}
                    liveTask={liveTaskByThreadId?.get(t.id)} onSelect={onSelectThread} onDelete={onDeleteThread}
                  />
                ))}
              </ul>
            </div>
          ) : null}

          {sections.length > 0 ? (
            <div className="space-y-2.5">
              {sections.map((section) => (
                <div key={section.label}>
                  <p className="px-2 pb-1 text-[10px] font-semibold tracking-wide text-ink-subtle uppercase">{section.label}</p>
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
                onClick={() => setQuickOpen((p) => !p)}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-[11px] font-medium text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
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

          {grouped.sealedCount > 0 && onOpenProcessHub ? (
            <button type="button" onClick={onOpenProcessHub} className="w-full cursor-pointer rounded-lg border border-border-hairline px-2.5 py-1.5 text-center text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary">
              Ver {grouped.sealedCount} {grouped.sealedCount === 1 ? 'sellado' : 'sellados'} en Procesos
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}
