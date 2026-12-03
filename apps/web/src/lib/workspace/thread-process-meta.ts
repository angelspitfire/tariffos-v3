import {
  deriveDeterministicThreadTriage,
  extractThreadTriageSignals,
} from '@tariffos/agent/client';
import type {
  OperationalStatus,
  ProcessItemProgress,
  ProcessKind,
  ProcessScopeFilter,
} from '@tariffos/shared-types';
import type { WorkspaceThread } from './types';

const MS_DAY = 86_400_000;
const MS_48H = 48 * 3_600_000;
const MAX_QUICK_LOOKUPS = 8;

export interface ThreadProcessSnapshot {
  processKind: ProcessKind;
  operationalStatus: OperationalStatus;
  primaryHsCode: string | null;
  itemProgress: ProcessItemProgress | null;
}

export interface SidebarGroupedThreads {
  buckets: {
    today: WorkspaceThread[];
    yesterday: WorkspaceThread[];
    older: WorkspaceThread[];
  };
  recentQuickLookups: WorkspaceThread[];
  activeCount: number;
  sealedCount: number;
}

export interface ProcessHubFilters {
  status?: OperationalStatus | 'all';
  kind?: ProcessKind | 'all';
  clientRef?: string;
  query?: string;
  includeArchived?: boolean;
  scope?: ProcessScopeFilter;
  currentUserId?: string;
}

/** Derives operational kind, status, HS headline, and batch progress via shared triage rules. */
export function deriveThreadProcessSnapshot(thread: WorkspaceThread): ThreadProcessSnapshot {
  const { primaryHsCode: derivedHs, itemProgress: derivedProgress, triageInput } =
    extractThreadTriageSignals(
      thread.messages as unknown as ReadonlyArray<Record<string, unknown>>,
      thread.processKind,
    );
  const triage = deriveDeterministicThreadTriage(triageInput);

  const primaryHsCode = derivedHs ?? thread.primaryHsCode ?? null;
  const itemProgress = derivedProgress ?? thread.itemProgress ?? null;
  let processKind: ProcessKind = thread.processKind ?? triage?.processKind ?? 'single_ruling';
  if (
    triage &&
    (processKind === 'quick_lookup' ||
      triage.processKind === 'oga_escalation' ||
      triage.processKind === 'invoice_batch')
  ) {
    processKind = triage.processKind;
  }

  let operationalStatus: OperationalStatus;
  if (thread.status === 'archived' || thread.operationalStatus === 'archived') {
    operationalStatus = 'archived';
  } else if (triage?.operationalStatus === 'approved' || thread.operationalStatus === 'approved') {
    operationalStatus = 'approved';
  } else if (triage?.operationalStatus === 'in_review' || thread.operationalStatus === 'in_review') {
    operationalStatus = 'in_review';
  } else if (triage?.operationalStatus === 'needs_input' || thread.operationalStatus === 'needs_input') {
    operationalStatus = 'needs_input';
  } else {
    operationalStatus = triage?.operationalStatus ?? thread.operationalStatus ?? 'processing';
  }

  return { processKind, operationalStatus, primaryHsCode, itemProgress };
}

function startOfUtcOrLocalDayMs(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function formatRelativeThreadTime(iso: string, nowMs = Date.now()): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffDays = Math.round((startOfUtcOrLocalDayMs(nowMs) - startOfUtcOrLocalDayMs(ts)) / MS_DAY);
  if (diffDays <= 0) {
    return new Date(ts).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  }
  if (diffDays === 1) return 'Ayer';
  return new Date(ts).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' });
}

export function groupThreadsForSidebar(
  threads: readonly WorkspaceThread[],
  nowMs = Date.now(),
): SidebarGroupedThreads {
  const buckets = { today: [] as WorkspaceThread[], yesterday: [] as WorkspaceThread[], older: [] as WorkspaceThread[] };
  const recentQuickLookups: WorkspaceThread[] = [];
  let sealedCount = 0;
  const todayStart = startOfUtcOrLocalDayMs(nowMs);

  for (const thread of threads) {
    const snap = deriveThreadProcessSnapshot(thread);
    if (snap.processKind === 'quick_lookup') {
      const ageMs = nowMs - new Date(thread.updatedAt).getTime();
      if (thread.status !== 'archived' && ageMs <= MS_48H && recentQuickLookups.length < MAX_QUICK_LOOKUPS) {
        recentQuickLookups.push(thread);
      }
      continue;
    }
    if (snap.operationalStatus === 'approved') {
      sealedCount += 1;
      continue;
    }
    if (snap.operationalStatus === 'archived') continue;

    const diffDays = Math.round((todayStart - startOfUtcOrLocalDayMs(new Date(thread.updatedAt).getTime())) / MS_DAY);
    if (diffDays <= 0) buckets.today.push(thread);
    else if (diffDays === 1) buckets.yesterday.push(thread);
    else buckets.older.push(thread);
  }

  return {
    buckets,
    recentQuickLookups,
    activeCount: buckets.today.length + buckets.yesterday.length + buckets.older.length,
    sealedCount,
  };
}

export function filterThreadsForProcessHub(
  threads: readonly WorkspaceThread[],
  filters: ProcessHubFilters,
): WorkspaceThread[] {
  const q = filters.query?.trim().toLowerCase() ?? '';
  return threads.filter((thread) => {
    const snap = deriveThreadProcessSnapshot(thread);
    if (snap.processKind === 'quick_lookup') return false;
    if (!filters.includeArchived && snap.operationalStatus === 'archived') return false;
    if (filters.status && filters.status !== 'all' && snap.operationalStatus !== filters.status) return false;
    if (filters.kind && filters.kind !== 'all' && snap.processKind !== filters.kind) return false;
    if (filters.clientRef && filters.clientRef !== 'all' && thread.clientRef !== filters.clientRef) return false;
    if (filters.scope === 'mine' && filters.currentUserId && thread.createdByUserId && thread.createdByUserId !== filters.currentUserId) {
      return false;
    }
    if (filters.scope === 'assigned' && filters.currentUserId && thread.assignedToUserId !== filters.currentUserId) {
      return false;
    }
    if (!q) return true;
    return (
      thread.title.toLowerCase().includes(q) ||
      (snap.primaryHsCode ?? '').toLowerCase().includes(q) ||
      (thread.clientRef ?? '').toLowerCase().includes(q)
    );
  });
}
