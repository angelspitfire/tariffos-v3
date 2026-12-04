import type { OperationalStatus } from '@tariffos/shared-types';
import { resolveTaskIntentBadge } from './task-intent';
import { deriveThreadProcessSnapshot } from './thread-process-meta';
import type { WorkspaceThread } from './types';

const STATUS_LABELS: Record<OperationalStatus, string> = {
  needs_input: 'Requiere dato',
  processing: 'En curso',
  in_review: 'Por aprobar',
  approved: 'Sellado',
  archived: 'Archivado',
};

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Builds a UTF-8 BOM CSV string for the filtered Process Hub threads. */
export function buildProcessHubCsv(
  threads: readonly WorkspaceThread[],
  memberNameById: ReadonlyMap<string, string>,
): string {
  const header = ['Título', 'Estado', 'Tipo', 'Código HS', 'Cliente/Ref', 'Responsable', 'Actualizado'];
  const rows = threads.map((thread) => {
    const snap = deriveThreadProcessSnapshot(thread);
    const intent = resolveTaskIntentBadge(thread);
    const assignee = thread.assignedToUserId ? (memberNameById.get(thread.assignedToUserId) ?? '') : '';
    return [
      thread.title,
      STATUS_LABELS[snap.operationalStatus],
      intent.label,
      snap.primaryHsCode ?? '',
      thread.clientRef ?? '',
      assignee,
      thread.updatedAt,
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return `\uFEFF${[header.join(','), ...rows].join('\n')}`;
}

/** Triggers a browser download for the Process Hub CSV export. */
export function downloadProcessHubCsv(
  threads: readonly WorkspaceThread[],
  memberNameById: ReadonlyMap<string, string>,
): void {
  const csv = buildProcessHubCsv(threads, memberNameById);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `procesos-haforis-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
