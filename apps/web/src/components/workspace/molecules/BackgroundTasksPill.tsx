'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { ChevronDown, ArrowUpRight } from 'lucide-react';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';

export interface BackgroundTasksPillProps {
  tasks: readonly UnifiedLiveTask[];
  onSelectTask?: (task: UnifiedLiveTask) => void;
}

/** Compact header indicator showing running background tasks (Eve + Inngest batches) with quick jump menu. */
export function BackgroundTasksPill({ tasks, onSelectTask }: BackgroundTasksPillProps) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isOpen = open && tasks.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [isOpen]);

  if (tasks.length === 0) return null;

  const ariaLabel = tasks.length === 1 ? '1 tarea en ejecución' : `${tasks.length} tareas en ejecución`;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={ariaLabel}
        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-2.5 text-[11px] font-semibold text-accent-ink transition-colors hover:bg-accent-soft/80 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-accent-brand tos-live-dot" aria-hidden="true" />
        <span className="tabular-nums">{tasks.length} en curso</span>
        <ChevronDown className={`h-3 w-3 shrink-0 opacity-75 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {isOpen ? (
          <m.div
            key="background-tasks-menu"
            role="menu"
            aria-label="Tareas activas en segundo plano"
            initial={reduceMotion ? false : { opacity: 0, y: -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: reduceMotion ? 0 : 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="origin-top-right absolute top-full right-0 z-40 mt-1.5 w-72 rounded-card border border-border-subtle bg-surface-panel p-1.5 shadow-elev-2"
          >
          <p className="px-2.5 py-1 text-[10px] font-semibold tracking-wide text-ink-subtle uppercase">
            En ejecución
          </p>
          {tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onSelectTask?.(task);
                setOpen(false);
              }}
              className="flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              <span className="flex min-w-0 items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-brand tos-live-dot" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-ink-primary">{task.title}</span>
                  <span className="block truncate text-[11px] text-accent-ink">{task.phaseLabel}</span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-[10px] font-mono text-ink-muted tabular-nums">
                {typeof task.progressPct === 'number' ? <span>{Math.round(task.progressPct)}%</span> : null}
                <ArrowUpRight className="h-3 w-3 text-ink-subtle" aria-hidden="true" />
              </span>
            </button>
          ))}
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
