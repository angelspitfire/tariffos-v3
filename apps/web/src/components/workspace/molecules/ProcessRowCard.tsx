'use client';

import { Archive, ArrowUpRight, FileDown, ShieldCheck, Tag, UserCheck } from 'lucide-react';
import type { OperationalStatus } from '@tariffos/shared-types';
import { resolveTaskIntentBadge, threadHasDossier } from '@/lib/workspace/task-intent';
import { deriveThreadProcessSnapshot, formatRelativeThreadTime } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { CopyHsButton } from '../atoms/CopyHsButton';
import { SealStamp } from '../atoms/SealStamp';

export interface ProcessRowCardProps {
  thread: WorkspaceThread;
  compact?: boolean;
  assigneeName?: string | null;
  canSeal?: boolean;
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

function buildProcessRowView(
  thread: WorkspaceThread,
  canSeal: boolean,
  hasQuickSeal: boolean,
  hasExportPdf: boolean,
) {
  const snap = deriveThreadProcessSnapshot(thread);
  const dot = STATUS_DOT[snap.operationalStatus];
  const intent = resolveTaskIntentBadge(thread);
  const kindLabel =
    snap.processKind === 'invoice_batch' && snap.itemProgress
      ? `Lote ${snap.itemProgress.completed}/${snap.itemProgress.total}`
      : intent.label;
  const hsCopyable =
    snap.primaryHsCode && /^\d{4}\./.test(snap.primaryHsCode) ? snap.primaryHsCode : null;
  const hasDossier = threadHasDossier(thread);
  const isArchived = snap.operationalStatus === 'archived';
  return {
    snap,
    dot,
    kindLabel,
    hsCopyable,
    isApproved: snap.operationalStatus === 'approved',
    canSealRow: Boolean(canSeal && hasQuickSeal && hasDossier && snap.operationalStatus !== 'approved' && !isArchived),
    canExportRow: hasDossier && hasExportPdf && !isArchived,
    canArchiveRow: !isArchived,
  };
}

function ProcessRowBadges({
  thread,
  assigneeName,
  view,
}: {
  thread: WorkspaceThread;
  assigneeName?: string | null;
  view: ReturnType<typeof buildProcessRowView>;
}) {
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
      <span className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-medium text-ink-muted">{view.kindLabel}</span>
      {view.hsCopyable ? (
        <CopyHsButton hsCode={view.hsCopyable} size="sm" className="text-accent-ink" />
      ) : view.snap.primaryHsCode ? (
        <span className="font-mono font-semibold text-accent-ink tabular-nums">{view.snap.primaryHsCode}</span>
      ) : null}
      {thread.clientRef ? (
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

export function ProcessRowCard({
  thread, compact = false, assigneeName, canSeal = false, onQuickSeal, onExportPdf, onOpen, onArchive,
}: ProcessRowCardProps) {
  const view = buildProcessRowView(thread, canSeal, Boolean(onQuickSeal), Boolean(onExportPdf));

  return (
    <article className={`rounded-card border border-border-subtle bg-surface-panel shadow-[var(--shadow-surface-lit)] transition-colors hover:border-accent-border/60 ${compact ? 'p-3' : 'flex flex-wrap items-center justify-between gap-3 px-4 py-3'}`}>
      <div className="min-w-0 flex-1 space-y-1">
        <ProcessRowBadges thread={thread} assigneeName={assigneeName} view={view} />
        <h3 className="truncate text-xs font-semibold text-ink-primary">{thread.title}</h3>
      </div>

      <div className={`flex items-center gap-1.5 ${compact ? 'mt-2.5 justify-between border-t border-border-hairline pt-2' : 'shrink-0'}`}>
        <span className="font-mono text-[11px] text-ink-subtle tabular-nums">{formatRelativeThreadTime(thread.updatedAt)}</span>
        <div className="flex items-center gap-1">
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
      </div>
    </article>
  );
}
