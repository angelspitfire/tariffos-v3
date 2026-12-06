import { deriveDeterministicThreadTriage, extractThreadTriageSignals } from '@tariffos/agent/client';
import type { OperationalStatus, ProcessItemProgress, ProcessKind, ProcessScopeFilter } from '@tariffos/shared-types';
import type { WorkspaceThread } from './types';

const MS_DAY = 86_400_000;
const MS_24H = 24 * 3_600_000;
const MS_48H = 48 * 3_600_000;
const MAX_QUICK_LOOKUPS = 8;
const MAX_RECENT_SEALED = 5;

export interface ProcessSlaBadge {
  label: '+24h' | '+48h';
  severity: 'warning' | 'critical';
}

/** Returns an aging SLA badge for bottleneck statuses (needs_input / in_review) >= 24h. */
export function getProcessSlaBadge(status: OperationalStatus, updatedAt: string, nowMs = Date.now()): ProcessSlaBadge | null {
  if (status !== 'needs_input' && status !== 'in_review') return null;
  const ageMs = nowMs - new Date(updatedAt).getTime();
  if (!Number.isFinite(ageMs) || ageMs < MS_24H) return null;
  return ageMs >= MS_48H ? { label: '+48h', severity: 'critical' } : { label: '+24h', severity: 'warning' };
}

export interface ThreadProcessSnapshot {
  processKind: ProcessKind;
  operationalStatus: OperationalStatus;
  primaryHsCode: string | null;
  itemProgress: ProcessItemProgress | null;
}

export interface SidebarGroupedThreads {
  buckets: { today: WorkspaceThread[]; yesterday: WorkspaceThread[]; older: WorkspaceThread[] };
  recentQuickLookups: WorkspaceThread[];
  recentSealed: WorkspaceThread[];
  activeCount: number;
  sealedCount: number;
}

export interface ProcessHubFilters {
  status?: OperationalStatus | 'all';
  kind?: ProcessKind | 'all';
  clientRef?: string;
  query?: string;
  includeArchived?: boolean;
  includeQuickLookups?: boolean;
  scope?: ProcessScopeFilter;
  currentUserId?: string;
}

/** Derives operational kind, status, HS headline, and batch progress via shared triage rules. */
export function deriveThreadProcessSnapshot(thread: WorkspaceThread): ThreadProcessSnapshot {
  const { primaryHsCode: derivedHs, itemProgress: derivedProgress, triageInput } =
    extractThreadTriageSignals(thread.messages as unknown as ReadonlyArray<Record<string, unknown>>, thread.processKind);
  const triage = deriveDeterministicThreadTriage(triageInput);

  const primaryHsCode = derivedHs ?? thread.primaryHsCode ?? null;
  const itemProgress = derivedProgress ?? thread.itemProgress ?? null;
  let processKind: ProcessKind = thread.processKind ?? triage?.processKind ?? 'single_ruling';
  if (triage && (processKind === 'quick_lookup' || triage.processKind === 'oga_escalation' || triage.processKind === 'invoice_batch')) {
    processKind = triage.processKind;
  }

  let operationalStatus: OperationalStatus;
  if (thread.status === 'archived' || thread.operationalStatus === 'archived') operationalStatus = 'archived';
  else if (triage?.operationalStatus === 'approved' || thread.operationalStatus === 'approved') operationalStatus = 'approved';
  else if (triage?.operationalStatus === 'in_review' || thread.operationalStatus === 'in_review') operationalStatus = 'in_review';
  else if (triage?.operationalStatus === 'needs_input' || thread.operationalStatus === 'needs_input') operationalStatus = 'needs_input';
  else operationalStatus = triage?.operationalStatus ?? thread.operationalStatus ?? 'processing';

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
  const recentSealed: WorkspaceThread[] = [];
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
      const ageMs = nowMs - new Date(thread.updatedAt).getTime();
      if (ageMs <= MS_48H && recentSealed.length < MAX_RECENT_SEALED) {
        recentSealed.push(thread);
      }
      continue;
    }
    if (snap.operationalStatus === 'archived') continue;

    const diffDays = Math.round((todayStart - startOfUtcOrLocalDayMs(new Date(thread.updatedAt).getTime())) / MS_DAY);
    if (diffDays <= 0) buckets.today.push(thread);
    else if (diffDays === 1) buckets.yesterday.push(thread);
    else buckets.older.push(thread);
  }

  return {
    buckets, recentQuickLookups, recentSealed,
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
    if (snap.processKind === 'quick_lookup' && !filters.includeQuickLookups && filters.kind !== 'quick_lookup') return false;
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

export type ProcessSortBy = 'recent' | 'priority' | 'oldest' | 'client';

const STATUS_PRIORITY: Record<OperationalStatus, number> = {
  needs_input: 0,
  in_review: 1,
  processing: 2,
  approved: 3,
  archived: 4,
};

/** Sorts Process Hub threads by recency, operational urgency, age, or client reference. */
export function sortThreadsForProcessHub(threads: readonly WorkspaceThread[], sortBy: ProcessSortBy): WorkspaceThread[] {
  const list = [...threads];
  const byDesc = (a: WorkspaceThread, b: WorkspaceThread) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  if (sortBy === 'oldest') return list.sort((a, b) => -byDesc(a, b));
  if (sortBy === 'priority') {
    return list.sort((a, b) => {
      const pa = STATUS_PRIORITY[deriveThreadProcessSnapshot(a).operationalStatus] ?? 9;
      const pb = STATUS_PRIORITY[deriveThreadProcessSnapshot(b).operationalStatus] ?? 9;
      return pa !== pb ? pa - pb : byDesc(a, b);
    });
  }
  if (sortBy === 'client') {
    return list.sort((a, b) => {
      const ca = a.clientRef?.trim() ?? '';
      const cb = b.clientRef?.trim() ?? '';
      if (!ca && !cb) return byDesc(a, b);
      if (!ca) return 1;
      if (!cb) return -1;
      const cmp = ca.localeCompare(cb, 'es');
      return cmp !== 0 ? cmp : byDesc(a, b);
    });
  }
  return list.sort(byDesc);
}
