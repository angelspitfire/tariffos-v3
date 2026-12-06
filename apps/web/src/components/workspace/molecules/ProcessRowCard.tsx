'use client';

import { Archive, ArrowUpRight, FileDown, RotateCcw, ShieldCheck, Tag, UserCheck } from 'lucide-react';
import type { AgencyMemberSummary, OperationalStatus } from '@tariffos/shared-types';
import { resolveTaskIntentBadge, threadHasDossier } from '@/lib/workspace/task-intent';
import { deriveThreadProcessSnapshot, formatRelativeThreadTime, getProcessSlaBadge } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { CopyHsButton } from '../atoms/CopyHsButton';
import { SealStamp } from '../atoms/SealStamp';
import { ClientRefInlineChip } from './ClientRefInlineChip';

export interface ProcessRowCardProps {
  thread: WorkspaceThread;
  compact?: boolean;
  assigneeName?: string | null;
  teamMembers?: readonly AgencyMemberSummary[];
  canSeal?: boolean;
  onAssign?: (threadId: string, assignedToUserId: string | null, targetName?: string) => void;
  onMoveStatus?: (threadId: string, status: OperationalStatus) => void;
  onRestore?: (threadId: string) => void;
  onUpdateClientRef?: (threadId: string, val: string | null) => void;
  onQuickSeal?: (threadId: string) => void;
  onExportPdf?: (threadId: string) => void;
  onOpen: (threadId: string) => void;
  onArchive: (threadId: string) => void;
}

const STATUS_DOT: Record<OperationalStatus, { label: string; cls: string }> = {
  needs_input: { label: 'Requiere dato', cls: 'bg-rose-500' },
  processing: { label: 'En curso', cls: 'bg-sky-500' },
  in_review: { label: 'Por aprobar', cls: 'bg-amber-500' },
  approved: { label: 'Sellado', cls: 'bg-seal-ink' },
  archived: { label: 'Archivado', cls: 'bg-ink-subtle' },
};

const ACTION_BTN =
  'inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-border-subtle px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

function buildProcessRowView(thread: WorkspaceThread, canSeal: boolean, hasQuickSeal: boolean, hasExportPdf: boolean) {
  const snap = deriveThreadProcessSnapshot(thread);
  const dot = STATUS_DOT[snap.operationalStatus];
  const intent = resolveTaskIntentBadge(thread);
  const kindLabel = snap.processKind === 'invoice_batch' && snap.itemProgress ? `Lote ${snap.itemProgress.completed}/${snap.itemProgress.total}` : intent.label;
  const hsCopyable = snap.primaryHsCode && /^\d{4}\./.test(snap.primaryHsCode) ? snap.primaryHsCode : null;
  const hasDossier = threadHasDossier(thread);
  const isArchived = snap.operationalStatus === 'archived';
  return {
    snap, dot, kindLabel, hsCopyable,
    isApproved: snap.operationalStatus === 'approved',
    canSealRow: Boolean(canSeal && hasQuickSeal && hasDossier && snap.operationalStatus !== 'approved' && !isArchived),
    canExportRow: hasDossier && hasExportPdf && !isArchived,
    canArchiveRow: !isArchived,
  };
}

function ProcessRowBadges({ thread, assigneeName, onUpdateClientRef, view }: {
  thread: WorkspaceThread;
  assigneeName?: string | null;
  onUpdateClientRef?: (threadId: string, val: string | null) => void;
  view: ReturnType<typeof buildProcessRowView>;
}) {
  const sla = getProcessSlaBadge(view.snap.operationalStatus, thread.updatedAt);
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px]">
      {view.isApproved ? (
        <SealStamp variant="mini" hsCode={view.snap.primaryHsCode ?? ''} />
      ) : (
        <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
          <span className={`h-2 w-2 rounded-full ${view.dot.cls}`} aria-hidden="true" />
          {view.dot.label}
        </span>
      )}
      {sla ? (
        <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${sla.severity === 'critical' ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400' : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'}`}>
          {sla.label}
        </span>
      ) : null}
      <span className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-medium text-ink-muted">{view.kindLabel}</span>
      {view.hsCopyable ? (
        <CopyHsButton hsCode={view.hsCopyable} size="sm" className="text-accent-ink" />
      ) : view.snap.primaryHsCode ? (
        <span className="font-mono font-semibold text-accent-ink tabular-nums">{view.snap.primaryHsCode}</span>
      ) : null}
      {onUpdateClientRef && view.canArchiveRow ? (
        <ClientRefInlineChip alwaysVisible value={thread.clientRef} onSave={(val) => onUpdateClientRef(thread.id, val)} />
      ) : thread.clientRef ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
          <Tag className="h-2.5 w-2.5" aria-hidden="true" />
          {thread.clientRef}
        </span>
      ) : null}
      {assigneeName ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-ink">
          <UserCheck className="h-2.5 w-2.5" aria-hidden="true" />
          {assigneeName}
        </span>
      ) : null}
    </div>
  );
}

function ProcessBatchBar({ thread, view }: { thread: WorkspaceThread; view: ReturnType<typeof buildProcessRowView> }) {
  const prog = view.snap.itemProgress;
  if (view.snap.processKind !== 'invoice_batch' || !prog || prog.total <= 0) return null;
  const completedPct = Math.min(100, Math.round((prog.completed / prog.total) * 100));
  const doubtPct = Math.min(100 - completedPct, Math.round((prog.needsInfo / prog.total) * 100));
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={`Progreso de lote ${thread.title}`}
        aria-valuenow={completedPct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="flex h-1.5 w-28 overflow-hidden rounded-full bg-surface-muted"
      >
        <div className="bg-accent-brand transition-[width]" style={{ width: `${completedPct}%` }} />
        {doubtPct > 0 ? <div className="bg-rose-500 transition-[width]" style={{ width: `${doubtPct}%` }} /> : null}
      </div>
      {prog.needsInfo > 0 ? (
        <span className="text-[10px] font-medium text-rose-600 dark:text-rose-400">{prog.needsInfo} con duda</span>
      ) : null}
    </div>
  );
}

function ProcessRowActions({
  thread, view, teamMembers, canMove, showAssignSelect,
  onMoveStatus, onAssign, onQuickSeal, onExportPdf, onRestore, onArchive, onOpen,
}: Pick<ProcessRowCardProps, 'thread' | 'teamMembers' | 'onMoveStatus' | 'onAssign' | 'onQuickSeal' | 'onExportPdf' | 'onRestore' | 'onArchive' | 'onOpen'> & {
  view: ReturnType<typeof buildProcessRowView>;
  canMove: boolean;
  showAssignSelect: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {canMove ? (
        <select aria-label={`Mover estado ${thread.title}`} value={view.snap.operationalStatus} onChange={(e) => onMoveStatus?.(thread.id, e.target.value as OperationalStatus)} className="h-7 cursor-pointer rounded-full border border-border-subtle bg-surface-muted/50 px-2 text-[11px] text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none">
          <option value="needs_input">Requiere dato</option>
          <option value="processing">En curso</option>
          <option value="in_review">Por aprobar</option>
          {view.isApproved ? <option value="approved">Sellado</option> : null}
        </select>
      ) : null}
      {showAssignSelect ? (
        <select aria-label={`Asignar responsable ${thread.title}`} value={thread.assignedToUserId ?? ''} onChange={(e) => { const nextId = e.target.value || null; onAssign?.(thread.id, nextId, nextId ? teamMembers?.find((m) => m.userId === nextId)?.fullName : undefined); }} className="h-7 max-w-32 cursor-pointer truncate rounded-full border border-border-subtle bg-surface-muted/50 px-2 text-[11px] text-ink-secondary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none">
          <option value="">Sin asignar</option>
          {teamMembers?.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
        </select>
      ) : null}
      {view.canSealRow ? (
        <button type="button" onClick={() => onQuickSeal?.(thread.id)} aria-label={`Sellar dictamen ${thread.title}`} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-accent-border bg-accent-soft px-2.5 text-[11px] font-semibold text-accent-ink transition-colors hover:bg-accent-soft/80 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Sellar
        </button>
      ) : null}
      {view.canExportRow ? (
        <button type="button" onClick={() => onExportPdf?.(thread.id)} aria-label={`Exportar PDF ${thread.title}`} className={ACTION_BTN} title="Descargar PDF">
          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">PDF</span>
        </button>
      ) : null}
      {!view.canArchiveRow && onRestore ? (
        <button type="button" onClick={() => onRestore(thread.id)} aria-label={`Restaurar proceso ${thread.title}`} className={ACTION_BTN}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Restaurar
        </button>
      ) : null}
      {view.canArchiveRow ? (
        <button type="button" onClick={() => onArchive(thread.id)} aria-label={`Archivar proceso ${thread.title}`} className={`${ACTION_BTN} w-7 justify-center px-0`}>
          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" onClick={() => onOpen(thread.id)} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-surface-inverted px-3 text-[11px] font-semibold text-ink-on-inverted transition-colors hover:bg-surface-inverted-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none">
        Abrir
        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ProcessRowCard({
  thread, compact = false, assigneeName, teamMembers, canSeal = false,
  onAssign, onMoveStatus, onRestore, onUpdateClientRef, onQuickSeal, onExportPdf, onOpen, onArchive,
}: ProcessRowCardProps) {
  const view = buildProcessRowView(thread, canSeal, Boolean(onQuickSeal), Boolean(onExportPdf));
  const showAssignSelect = Boolean(onAssign && teamMembers && teamMembers.length > 0 && view.canArchiveRow);
  const canMove = Boolean(onMoveStatus && view.canArchiveRow);

  return (
    <article
      draggable={canMove}
      onDragStart={canMove ? (e) => { e.dataTransfer?.setData('text/plain', thread.id); } : undefined}
      className={`rounded-card border border-border-subtle bg-surface-panel shadow-[var(--shadow-workspace-card)] transition-colors hover:border-accent-border/60 ${canMove ? 'cursor-grab active:cursor-grabbing' : ''} ${compact ? 'p-3' : 'flex flex-wrap items-center justify-between gap-3 px-4 py-3'}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <ProcessRowBadges thread={thread} assigneeName={showAssignSelect ? null : assigneeName} onUpdateClientRef={onUpdateClientRef} view={view} />
        <h3 className="truncate text-xs font-semibold text-ink-primary">{thread.title}</h3>
        <ProcessBatchBar thread={thread} view={view} />
      </div>
      <div className={`flex flex-wrap items-center gap-1.5 ${compact ? 'mt-2.5 justify-between border-t border-border-hairline pt-2' : 'shrink-0'}`}>
        <span className="font-mono text-[11px] text-ink-subtle tabular-nums">{formatRelativeThreadTime(thread.updatedAt)}</span>
        <ProcessRowActions
          thread={thread} view={view} teamMembers={teamMembers} canMove={canMove} showAssignSelect={showAssignSelect}
          onMoveStatus={onMoveStatus} onAssign={onAssign} onQuickSeal={onQuickSeal} onExportPdf={onExportPdf}
          onRestore={onRestore} onArchive={onArchive} onOpen={onOpen}
        />
      </div>
    </article>
  );
}
