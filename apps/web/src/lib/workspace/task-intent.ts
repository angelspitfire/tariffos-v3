import type { AgencyRole } from '@tariffos/shared-types';
import { deriveThreadProcessSnapshot } from './thread-process-meta';
import type { WorkspaceThread } from './types';

export type TaskIntentKind = 'lookup' | 'classification' | 'valuation' | 'viability' | 'batch';

export interface TaskIntentBadge {
  intent: TaskIntentKind;
  label: string;
}

const VIABILITY_RE = /\b(permis\w*|sencamer|insai|sacs|minpal|viabilidad|oga|restricci[oó]n|certificado|racda)\b/i;
const VALUATION_RE = /\b(cif|fob|cfr|valoraci[oó]n|liquidaci[oó]n|cu[aá]nto paga|tributo|impuesto|arancel total)\b/i;

/** Resolves a human-readable operational intent label for a task row or card. */
export function resolveTaskIntentBadge(thread: WorkspaceThread): TaskIntentBadge {
  const snap = deriveThreadProcessSnapshot(thread);
  if (snap.processKind === 'invoice_batch') return { intent: 'batch', label: 'Lote' };

  const hasDossier = threadHasDossier(thread);
  const hasPermits = thread.messages.some((m) =>
    m.envelope?.canvasComponents.some((c) => c.type === 'dossier' && c.permits.length > 0),
  );
  const firstUserText = thread.messages.find((m) => m.role === 'user')?.text ?? thread.title;

  if (snap.processKind === 'oga_escalation' || hasPermits || VIABILITY_RE.test(firstUserText)) {
    return { intent: 'viability', label: 'Viabilidad' };
  }
  if (snap.processKind === 'cif_simulation' || (!hasDossier && VALUATION_RE.test(firstUserText))) {
    return { intent: 'valuation', label: 'Valoración' };
  }
  if (hasDossier || thread.messages.some((m) => m.envelope?.inlineComponents.some((c) => c.type === 'verdict'))) {
    return { intent: 'classification', label: 'Clasificación' };
  }
  if (snap.processKind === 'quick_lookup') return { intent: 'lookup', label: 'Consulta' };
  return { intent: 'classification', label: 'Clasificación' };
}

/** Checks whether a thread already contains at least one settled dossier canvas component. */
export function threadHasDossier(thread: WorkspaceThread): boolean {
  return thread.messages.some((m) => m.envelope?.canvasComponents.some((c) => c.type === 'dossier'));
}

/** Computes the actionable queue tailored to the current operator's agency role. */
export function computeMyQueueThreads(
  threads: readonly WorkspaceThread[],
  options: { role: AgencyRole; currentUserId?: string },
): WorkspaceThread[] {
  return threads.filter((thread) => {
    const snap = deriveThreadProcessSnapshot(thread);
    if (snap.processKind === 'quick_lookup' || snap.operationalStatus === 'archived' || snap.operationalStatus === 'approved') {
      return false;
    }
    if (options.role === 'REVIEWER') {
      if (snap.operationalStatus !== 'in_review') return false;
      return !thread.assignedToUserId || !options.currentUserId || thread.assignedToUserId === options.currentUserId;
    }
    if (options.role === 'ANALYST') {
      if (snap.operationalStatus !== 'needs_input' && snap.operationalStatus !== 'processing') return false;
      return !thread.createdByUserId || !options.currentUserId || thread.createdByUserId === options.currentUserId;
    }
    return snap.operationalStatus === 'in_review' || snap.operationalStatus === 'needs_input';
  });
}
