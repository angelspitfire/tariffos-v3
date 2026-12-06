'use client';

import type { ProcessKind } from '@tariffos/shared-types';
import type { ProcessSortBy } from '@/lib/workspace/thread-process-meta';

export interface ProcessHubFilterRowProps {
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
  kindFilter, onChangeKind, clientRefs, clientFilter,
  onChangeClient, sortBy, onChangeSort, includeArchived, onChangeArchived,
  includeQuickLookups = false, onChangeQuickLookups,
}: ProcessHubFilterRowProps) {
  return (
    <div className="tos-disclosure-in flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface-panel p-2.5">
      <select
        aria-label="Filtrar por tipo de proceso"
        value={kindFilter}
        onChange={(e) => onChangeKind(e.target.value as ProcessKind | 'all')}
        className="h-8 rounded-full border border-border-subtle bg-surface-muted/50 px-3 text-xs text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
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
          className="h-8 rounded-full border border-border-subtle bg-surface-muted/50 px-3 text-xs text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <option value="all">Todos los clientes</option>
          {clientRefs.map((ref) => <option key={ref} value={ref}>{ref}</option>)}
        </select>
      ) : null}
      <select
        aria-label="Ordenar procesos"
        value={sortBy}
        onChange={(e) => onChangeSort(e.target.value as ProcessSortBy)}
        className="h-8 rounded-full border border-border-subtle bg-surface-muted/50 px-3 text-xs text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <option value="recent">Más recientes</option>
        <option value="priority">Prioridad operativa</option>
        <option value="oldest">Más antiguos</option>
        <option value="client">Cliente / Ref</option>
      </select>
      {onChangeQuickLookups ? (
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted/50 px-3 py-1.5 text-xs text-ink-secondary">
          <input type="checkbox" checked={includeQuickLookups} onChange={(e) => onChangeQuickLookups(e.target.checked)} className="accent-accent-brand" />
          Incluir consultas
        </label>
      ) : null}
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted/50 px-3 py-1.5 text-xs text-ink-secondary">
        <input type="checkbox" checked={includeArchived} onChange={(e) => onChangeArchived(e.target.checked)} className="accent-accent-brand" />
        Ver archivados
      </label>
    </div>
  );
}
