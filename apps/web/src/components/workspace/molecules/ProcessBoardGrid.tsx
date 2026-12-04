'use client';

import type { OperationalStatus } from '@tariffos/shared-types';
import { threadHasDossier } from '@/lib/workspace/task-intent';
import { deriveThreadProcessSnapshot } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { ProcessRowCard, type ProcessRowCardProps } from './ProcessRowCard';

const BOARD_COLUMNS: ReadonlyArray<{ status: 'needs_input' | 'processing' | 'in_review' | 'approved'; title: string }> = [
  { status: 'needs_input', title: 'Requiere dato' },
  { status: 'processing', title: 'En curso' },
  { status: 'in_review', title: 'Por aprobar' },
  { status: 'approved', title: 'Sellados' },
];

export interface ProcessBoardGridProps
  extends Pick<
    ProcessRowCardProps,
    'teamMembers' | 'canSeal' | 'onAssign' | 'onMoveStatus' | 'onRestore' | 'onUpdateClientRef' | 'onQuickSeal' | 'onExportPdf' | 'onOpen' | 'onArchive'
  > {
  threads: readonly WorkspaceThread[];
  allThreads: readonly WorkspaceThread[];
  memberNameById: ReadonlyMap<string, string>;
}

export function ProcessBoardGrid({
  threads, allThreads, memberNameById, teamMembers, canSeal,
  onAssign, onMoveStatus, onRestore, onUpdateClientRef, onQuickSeal, onExportPdf, onOpen, onArchive,
}: ProcessBoardGridProps) {
  const handleDrop = (colStatus: OperationalStatus) => (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const threadId = e.dataTransfer?.getData('text/plain');
    if (!threadId) return;
    const dragged = allThreads.find((t) => t.id === threadId);
    if (!dragged || deriveThreadProcessSnapshot(dragged).operationalStatus === colStatus) return;
    if (colStatus === 'approved') {
      if (canSeal && threadHasDossier(dragged)) onQuickSeal?.(threadId);
      return;
    }
    onMoveStatus?.(threadId, colStatus);
  };

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {BOARD_COLUMNS.map((col) => {
        const items = threads.filter((t) => deriveThreadProcessSnapshot(t).operationalStatus === col.status);
        return (
          <section
            key={col.status}
            aria-label={`Columna ${col.title}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop(col.status)}
            className="flex flex-col gap-2 rounded-card border border-border-subtle bg-surface-muted/40 p-2.5"
          >
            <div className="flex items-center justify-between px-1 text-xs font-semibold text-ink-secondary">
              <span>{col.title}</span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">{items.length}</span>
            </div>
            {items.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-ink-subtle">Sin procesos</p>
            ) : (
              items.map((thread) => (
                <ProcessRowCard
                  key={thread.id} compact thread={thread} teamMembers={teamMembers} canSeal={canSeal}
                  onAssign={onAssign} onMoveStatus={onMoveStatus} onRestore={onRestore} onUpdateClientRef={onUpdateClientRef}
                  onQuickSeal={onQuickSeal} onExportPdf={onExportPdf}
                  assigneeName={thread.assignedToUserId ? memberNameById.get(thread.assignedToUserId) ?? null : null}
                  onOpen={onOpen} onArchive={onArchive}
                />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
