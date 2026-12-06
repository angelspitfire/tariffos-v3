'use client';

import { Search, X } from 'lucide-react';
import type { ProcessKind } from '@tariffos/shared-types';
import type { ProcessSortBy } from '@/lib/workspace/thread-process-meta';

export interface ProcessHubFilterRowProps {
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
  includeQuickLookups?: boolean;
  onChangeQuickLookups?: (checked: boolean) => void;
}

export function ProcessHubFilterRow({
  query, onChangeQuery, kindFilter, onChangeKind, clientRefs, clientFilter,
  onChangeClient, sortBy, onChangeSort, includeArchived, onChangeArchived,
  includeQuickLookups = false, onChangeQuickLookups,
}: ProcessHubFilterRowProps) {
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
        <option value="quick_lookup">Consultas rápidas</option>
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
      {onChangeQuickLookups ? (
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs text-ink-secondary">
          <input type="checkbox" checked={includeQuickLookups} onChange={(e) => onChangeQuickLookups(e.target.checked)} className="accent-accent-brand" />
          Incluir consultas
        </label>
      ) : null}
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs text-ink-secondary">
        <input type="checkbox" checked={includeArchived} onChange={(e) => onChangeArchived(e.target.checked)} className="accent-accent-brand" />
        Ver archivados
      </label>
    </div>
  );
}
