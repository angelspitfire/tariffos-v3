'use client';

import { useEffect, useMemo, useState } from 'react';
import { Columns3, Download, Layers, List, Plus, X } from 'lucide-react';
import { canSealDossier, type AgencyMemberSummary, type AgencyRole, type ApprovalWorkflowMode, type OperationalStatus, type ProcessKind, type ProcessScopeFilter } from '@tariffos/shared-types';
import { downloadProcessHubCsv } from '@/lib/workspace/process-hub-csv';
import { computeMyQueueThreads } from '@/lib/workspace/task-intent';
import { deriveThreadProcessSnapshot, filterThreadsForProcessHub, sortThreadsForProcessHub, type ProcessSortBy } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { ProcessBoardGrid } from '../molecules/ProcessBoardGrid';
import { ProcessHubToolbar } from '../molecules/ProcessHubToolbar';
import { ProcessKpiStrip } from '../molecules/ProcessKpiStrip';
import { ProcessRowCard } from '../molecules/ProcessRowCard';

export interface ProcessHubViewProps {
  threads: readonly WorkspaceThread[];
  agencyRole?: AgencyRole;
  approvalWorkflowMode?: ApprovalWorkflowMode;
  isTrialPlan?: boolean;
  currentUserId?: string;
  teamMembers?: readonly AgencyMemberSummary[];
  onAssignProcess?: (threadId: string, assignedToUserId: string | null, targetName?: string) => void;
  onMoveStatus?: (threadId: string, status: OperationalStatus) => void;
  onRestoreProcess?: (threadId: string) => void;
  onUpdateClientRef?: (threadId: string, val: string | null) => void;
  onQuickSealProcess?: (threadId: string) => void;
  onExportProcessPdf?: (threadId: string) => void;
  onOpenProcess: (threadId: string) => void;
  onArchiveProcess: (threadId: string) => void;
  onNewThread: () => void;
  onClose: () => void;
}

const EMPTY_TEAM_MEMBERS: readonly AgencyMemberSummary[] = [];
const VIEW_MODE_STORAGE_KEY = 'tariffos:process-hub-view-mode';

export function ProcessHubView({
  threads, agencyRole = 'OWNER', approvalWorkflowMode = 'agent_decides', isTrialPlan = false, currentUserId, teamMembers = EMPTY_TEAM_MEMBERS,
  onAssignProcess, onMoveStatus, onRestoreProcess, onUpdateClientRef, onQuickSealProcess, onExportProcessPdf, onOpenProcess, onArchiveProcess, onNewThread, onClose,
}: ProcessHubViewProps) {
  const [viewMode, setViewModeState] = useState<'table' | 'board'>('board');

  useEffect(() => {
    try {
      if (window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'table') setViewModeState('table');
    } catch { /* noop */ }
  }, []);

  const setViewMode = (mode: 'table' | 'board') => {
    setViewModeState(mode);
    try { window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode); } catch { /* noop */ }
  };
  const [scopeFilter, setScopeFilter] = useState<ProcessScopeFilter>(agencyRole === 'ANALYST' ? 'mine' : 'agency');
  const [statusFilter, setStatusFilter] = useState<OperationalStatus | 'all'>(agencyRole === 'REVIEWER' ? 'in_review' : 'all');
  const [myQueueOnly, setMyQueueOnly] = useState(false);
  const [kindFilter, setKindFilter] = useState<ProcessKind | 'all'>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<ProcessSortBy>('recent');
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [includeQuickLookups, setIncludeQuickLookups] = useState(false);

  useEffect(() => {
    setScopeFilter(agencyRole === 'ANALYST' ? 'mine' : 'agency');
    setStatusFilter(agencyRole === 'REVIEWER' ? 'in_review' : 'all');
  }, [agencyRole]);

  const memberNameById = useMemo(() => new Map(teamMembers.map((m) => [m.userId, m.fullName])), [teamMembers]);

  const counts = useMemo(() => {
    const out = { needs_input: 0, processing: 0, in_review: 0, approved: 0 };
    for (const thread of threads) {
      const snap = deriveThreadProcessSnapshot(thread);
      if (snap.processKind === 'quick_lookup' || snap.operationalStatus === 'archived') continue;
      if (snap.operationalStatus in out) out[snap.operationalStatus as keyof typeof out] += 1;
    }
    return out;
  }, [threads]);

  const totalOperationalCount = counts.needs_input + counts.processing + counts.in_review + counts.approved;
  const clientRefs = useMemo(
    () => Array.from(new Set(threads.map((t) => t.clientRef?.trim()).filter((v): v is string => Boolean(v)))).sort(),
    [threads],
  );

  const myQueueThreads = useMemo(() => computeMyQueueThreads(threads, { role: agencyRole, currentUserId }), [agencyRole, currentUserId, threads]);
  const myQueueIds = useMemo(() => new Set(myQueueThreads.map((t) => t.id)), [myQueueThreads]);
  const canSeal = !isTrialPlan && canSealDossier(agencyRole, approvalWorkflowMode);

  const filtered = useMemo(() => {
    const base = filterThreadsForProcessHub(threads, {
      status: statusFilter, kind: kindFilter, clientRef: clientFilter, query,
      includeArchived, includeQuickLookups, scope: scopeFilter, currentUserId,
    });
    const scoped = myQueueOnly ? base.filter((t) => myQueueIds.has(t.id)) : base;
    return sortThreadsForProcessHub(scoped, sortBy);
  }, [clientFilter, currentUserId, includeArchived, includeQuickLookups, kindFilter, myQueueIds, myQueueOnly, query, scopeFilter, sortBy, statusFilter, threads]);

  const hasActiveFilters = Boolean(query.trim() || statusFilter !== 'all' || kindFilter !== 'all' || clientFilter !== 'all' || myQueueOnly || includeArchived || includeQuickLookups);
  const handleResetFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setKindFilter('all');
    setClientFilter('all');
    setMyQueueOnly(false);
    setIncludeArchived(false);
    setIncludeQuickLookups(false);
  };

  const toggleStatusFilter = (status: OperationalStatus) => setStatusFilter((curr) => (curr === status ? 'all' : status));
  const handleToggleMyQueue = () => {
    const next = !myQueueOnly;
    setMyQueueOnly(next);
    if (next) setStatusFilter('all');
  };

  return (
    <div className="flex h-full flex-col bg-surface-app">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-panel px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-accent-ink" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Centro de Procesos</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-border-subtle bg-surface-muted/60 p-0.5">
            <button type="button" aria-pressed={viewMode === 'table'} onClick={() => setViewMode('table')} className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${viewMode === 'table' ? 'bg-surface-panel text-ink-primary shadow-2xs' : 'text-ink-muted hover:text-ink-primary'}`}>
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              Tabla
            </button>
            <button type="button" aria-pressed={viewMode === 'board'} onClick={() => setViewMode('board')} className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${viewMode === 'board' ? 'bg-surface-panel text-ink-primary shadow-2xs' : 'text-ink-muted hover:text-ink-primary'}`}>
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              Tablero
            </button>
          </div>
          <button type="button" disabled={filtered.length === 0} onClick={() => downloadProcessHubCsv(filtered, memberNameById)} className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar CSV
          </button>
          <button type="button" onClick={onNewThread} className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-surface-inverted px-3 py-1.5 text-xs font-semibold text-ink-on-inverted transition-colors hover:bg-surface-inverted-hover">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nueva tarea
          </button>
          <button type="button" onClick={onClose} className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Volver a la tarea
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <ProcessKpiStrip counts={counts} activeStatus={statusFilter} onToggleStatus={toggleStatusFilter} />
        <ProcessHubToolbar
          scopeFilter={scopeFilter} onChangeScope={setScopeFilter} query={query} onChangeQuery={setQuery}
          kindFilter={kindFilter} onChangeKind={setKindFilter} clientRefs={clientRefs} clientFilter={clientFilter}
          onChangeClient={setClientFilter} sortBy={sortBy} onChangeSort={setSortBy}
          includeArchived={includeArchived} onChangeArchived={setIncludeArchived}
          includeQuickLookups={includeQuickLookups} onChangeQuickLookups={setIncludeQuickLookups}
          hasActiveFilters={hasActiveFilters} onResetFilters={handleResetFilters}
          totalCount={totalOperationalCount} filteredCount={filtered.length}
          showScopeBar={teamMembers.length > 0 || agencyRole === 'ANALYST'}
          myQueueOnly={myQueueOnly} myQueueCount={myQueueThreads.length}
          onToggleMyQueue={handleToggleMyQueue}
        />

        {filtered.length === 0 ? (
          <div className="space-y-2 rounded-card border border-dashed border-border-subtle bg-surface-panel p-8 text-center">
            <p className="text-xs text-ink-muted">No hay procesos operativos para los filtros actuales.</p>
            {hasActiveFilters ? (
              <button type="button" onClick={handleResetFilters} className="inline-flex cursor-pointer items-center rounded-full border border-border-subtle px-3 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-hover">
                Limpiar filtros
              </button>
            ) : null}
          </div>
        ) : viewMode === 'table' ? (
          <div className="space-y-2">
            {filtered.map((thread) => (
              <ProcessRowCard
                key={thread.id} thread={thread} teamMembers={teamMembers} canSeal={canSeal}
                onAssign={onAssignProcess} onMoveStatus={onMoveStatus} onRestore={onRestoreProcess} onUpdateClientRef={onUpdateClientRef}
                onQuickSeal={onQuickSealProcess} onExportPdf={onExportProcessPdf}
                assigneeName={thread.assignedToUserId ? memberNameById.get(thread.assignedToUserId) ?? null : null}
                onOpen={onOpenProcess} onArchive={onArchiveProcess}
              />
            ))}
          </div>
        ) : (
          <ProcessBoardGrid
            threads={filtered} allThreads={threads} memberNameById={memberNameById}
            teamMembers={teamMembers} canSeal={canSeal} onAssign={onAssignProcess}
            onMoveStatus={onMoveStatus} onRestore={onRestoreProcess} onUpdateClientRef={onUpdateClientRef}
            onQuickSeal={onQuickSealProcess} onExportPdf={onExportProcessPdf}
            onOpen={onOpenProcess} onArchive={onArchiveProcess}
          />
        )}
      </div>
    </div>
  );
}
