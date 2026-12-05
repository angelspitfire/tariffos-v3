'use client';

import { m, useReducedMotion } from 'framer-motion';
import { RotateCcw, Search, X } from 'lucide-react';
import type { ProcessKind, ProcessScopeFilter } from '@tariffos/shared-types';
import type { ProcessSortBy } from '@/lib/workspace/thread-process-meta';

export interface ProcessHubToolbarProps {
  scopeFilter: ProcessScopeFilter;
  onChangeScope: (scope: ProcessScopeFilter) => void;
  query: string;
  onChangeQuery: (q: string) => void;
  kindFilter: ProcessKind | 'all';
  onChangeKind: (kind: ProcessKind | 'all') => void;
  clientRefs: readonly string[];
  clientFilter: string;
  onChangeClient: (client: string) => void;
  sortBy: ProcessSortBy;
  onChangeSort: (sort: ProcessSortBy) => void;
  includeArchived: boolean;
  onChangeArchived: (checked: boolean) => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  totalCount?: number;
  filteredCount?: number;
  showScopeBar?: boolean;
  myQueueOnly?: boolean;
  myQueueCount?: number;
  onToggleMyQueue?: () => void;
}

const SCOPES: ReadonlyArray<{ id: ProcessScopeFilter; label: string }> = [
  { id: 'mine', label: 'Mis procesos' },
  { id: 'assigned', label: 'Asignados a mí' },
  { id: 'agency', label: 'Toda la agencia' },
];

function ProcessHubFilterRow({
  query, onChangeQuery, kindFilter, onChangeKind, clientRefs, clientFilter,
  onChangeClient, sortBy, onChangeSort, includeArchived, onChangeArchived,
}: Pick<
  ProcessHubToolbarProps,
  'query' | 'onChangeQuery' | 'kindFilter' | 'onChangeKind' | 'clientRefs' | 'clientFilter' | 'onChangeClient' | 'sortBy' | 'onChangeSort' | 'includeArchived' | 'onChangeArchived'
>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-52 flex-1">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="Buscar por producto, HS o cliente…"
          aria-label="Filtrar procesos"
          className="h-8 w-full rounded-full border border-border-subtle bg-surface-panel pr-8 pl-8 text-xs text-ink-primary placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        />
        {query.length > 0 ? (
          <button
            type="button"
            onClick={() => onChangeQuery('')}
            aria-label="Limpiar búsqueda"
            className="absolute top-1.5 right-2 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-ink-subtle hover:bg-surface-hover hover:text-ink-primary"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <select
        aria-label="Filtrar por tipo de proceso"
        value={kindFilter}
        onChange={(e) => onChangeKind(e.target.value as ProcessKind | 'all')}
        className="h-8 rounded-full border border-border-subtle bg-surface-panel px-3 text-xs text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <option value="all">Todos los tipos</option>
        <option value="single_ruling">Dictámenes</option>
        <option value="invoice_batch">Lotes</option>
        <option value="oga_escalation">OGA / Revisión</option>
        <option value="cif_simulation">Cálculo CIF</option>
      </select>
      {clientRefs.length > 0 ? (
        <select
          aria-label="Filtrar por cliente o referencia"
          value={clientFilter}
          onChange={(e) => onChangeClient(e.target.value)}
          className="h-8 rounded-full border border-border-subtle bg-surface-panel px-3 text-xs text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <option value="all">Todos los clientes</option>
          {clientRefs.map((ref) => <option key={ref} value={ref}>{ref}</option>)}
        </select>
      ) : null}
      <select
        aria-label="Ordenar procesos"
        value={sortBy}
        onChange={(e) => onChangeSort(e.target.value as ProcessSortBy)}
        className="h-8 rounded-full border border-border-subtle bg-surface-panel px-3 text-xs text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <option value="recent">Más recientes</option>
        <option value="priority">Prioridad operativa</option>
        <option value="oldest">Más antiguos</option>
        <option value="client">Cliente / Ref</option>
      </select>
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs text-ink-secondary">
        <input type="checkbox" checked={includeArchived} onChange={(e) => onChangeArchived(e.target.checked)} className="accent-accent-brand" />
        Ver archivados
      </label>
    </div>
  );
}

function formatToolbarSummary(filteredCount?: number, totalCount?: number): string | null {
  if (typeof filteredCount !== 'number' || typeof totalCount !== 'number') return null;
  if (filteredCount === totalCount) return `${totalCount} ${totalCount === 1 ? 'proceso' : 'procesos'}`;
  return `Mostrando ${filteredCount} de ${totalCount}`;
}

function MyQueueToggle({ active, count, onClick }: { active: boolean; count: number; onClick?: () => void }) {
  if (!onClick) return null;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
        active ? 'border-accent-brand bg-accent-brand text-white' : 'border-accent-border bg-accent-soft/60 text-accent-ink hover:bg-accent-soft'
      }`}
    >
      <span>Mi cola</span>
      <span className={`rounded-full px-1.5 font-mono text-[10px] tabular-nums ${active ? 'bg-white/20 text-white' : 'bg-surface-panel text-accent-ink'}`}>
        {count}
      </span>
    </button>
  );
}

function ScopeSelectorGroup({ scopeFilter, onChangeScope }: { scopeFilter: ProcessScopeFilter; onChangeScope: (s: ProcessScopeFilter) => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <div role="group" aria-label="Alcance de procesos" className="inline-flex flex-wrap gap-1 rounded-full border border-border-subtle bg-surface-muted/50 p-0.5">
      {SCOPES.map((s) => {
        const active = scopeFilter === s.id;
        return (
          <button
            key={s.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChangeScope(s.id)}
            className={`relative cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
              active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            {active ? (
              <m.span
                layoutId="process-hub-scope-pill"
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 rounded-full bg-surface-panel shadow-2xs"
                aria-hidden="true"
              />
            ) : null}
            <span className="relative z-10">{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ProcessHubToolbar({
  scopeFilter, onChangeScope, query, onChangeQuery, kindFilter, onChangeKind,
  clientRefs, clientFilter, onChangeClient, sortBy, onChangeSort, includeArchived, onChangeArchived,
  hasActiveFilters = false, onResetFilters, totalCount, filteredCount,
  showScopeBar = true, myQueueOnly = false, myQueueCount = 0, onToggleMyQueue,
}: ProcessHubToolbarProps) {
  const summaryText = formatToolbarSummary(filteredCount, totalCount);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <MyQueueToggle active={myQueueOnly} count={myQueueCount} onClick={onToggleMyQueue} />
          {showScopeBar ? <ScopeSelectorGroup scopeFilter={scopeFilter} onChangeScope={onChangeScope} /> : null}
        </div>
        <div className="flex items-center gap-2">
          {summaryText ? <span aria-label="Resumen de resultados" className="font-mono text-[11px] text-ink-muted tabular-nums">{summaryText}</span> : null}
          {hasActiveFilters && onResetFilters ? (
            <button type="button" onClick={onResetFilters} className="tos-tactile inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface-panel px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary">
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Limpiar filtros
            </button>
          ) : null}
        </div>
      </div>

      <ProcessHubFilterRow
        query={query} onChangeQuery={onChangeQuery} kindFilter={kindFilter} onChangeKind={onChangeKind}
        clientRefs={clientRefs} clientFilter={clientFilter} onChangeClient={onChangeClient}
        sortBy={sortBy} onChangeSort={onChangeSort} includeArchived={includeArchived} onChangeArchived={onChangeArchived}
      />
    </div>
  );
}
