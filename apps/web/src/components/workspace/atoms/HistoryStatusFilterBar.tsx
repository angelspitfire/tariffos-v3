'use client';

export type SidebarStatusFilter = 'all' | 'needs_input' | 'in_review';

export interface HistoryStatusFilterBarProps {
  totalCount: number;
  needsInputCount: number;
  inReviewCount: number;
  activeFilter: SidebarStatusFilter;
  onChangeFilter: (filter: SidebarStatusFilter) => void;
}

/** Compact operational-status filter pills shown in the sidebar when action/review items exist. */
export function HistoryStatusFilterBar({
  totalCount,
  needsInputCount,
  inReviewCount,
  activeFilter,
  onChangeFilter,
}: HistoryStatusFilterBarProps) {
  if (needsInputCount === 0 && inReviewCount === 0) return null;

  const pills: Array<{ id: SidebarStatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'Todos', count: totalCount },
  ];
  if (needsInputCount > 0) pills.push({ id: 'needs_input', label: 'Requieren dato', count: needsInputCount });
  if (inReviewCount > 0) pills.push({ id: 'in_review', label: 'En revisión', count: inReviewCount });

  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filtrar por estado">
      {pills.map((pill) => (
        <button
          key={pill.id}
          type="button"
          aria-pressed={activeFilter === pill.id}
          onClick={() => onChangeFilter(pill.id)}
          className={`cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
            activeFilter === pill.id
              ? 'bg-accent-soft text-accent-ink'
              : 'bg-surface-subtle text-ink-muted hover:text-ink-primary'
          }`}
        >
          {pill.label} <span className="font-mono tabular-nums opacity-75">{pill.count}</span>
        </button>
      ))}
    </div>
  );
}
