import type { WorkspaceThread } from '@/lib/workspace/types';

const RECENT_BATCH_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_HYDRATED_FILINGS = 30;

export interface LiveBatchFilingLike {
  id: string;
  referenceId: string;
  status: string | null;
  transactionDetails?: unknown;
}

export interface ThreadFilingLinkRow {
  id: string;
  filingId?: string | null;
}

/** Queries recent In-progress or recently Completed filings for tenant F5 hydration. */
export async function findLiveBatchFilings(
  tenantDb: { filing?: { findMany?: (...args: never[]) => Promise<LiveBatchFilingLike[]> } },
  tenantId: string,
): Promise<LiveBatchFilingLike[]> {
  if (typeof tenantDb.filing?.findMany !== 'function') return [];
  const cutoff = new Date(Date.now() - RECENT_BATCH_WINDOW_MS);
  const query = tenantDb.filing as {
    findMany: (args: {
      where: {
        tenantId: string;
        status: { in: string[] };
        updatedAt: { gte: Date };
      };
      select: { id: true; referenceId: true; status: true; transactionDetails: true };
      orderBy: { updatedAt: 'desc' };
      take: number;
    }) => Promise<LiveBatchFilingLike[]>;
  };
  return query.findMany({
    where: {
      tenantId,
      status: { in: ['In progress', 'Completed'] },
      updatedAt: { gte: cutoff },
    },
    select: { id: true, referenceId: true, status: true, transactionDetails: true },
    orderBy: { updatedAt: 'desc' },
    take: MAX_HYDRATED_FILINGS,
  });
}

/** Attaches active or unsettled Completed Filing batch jobs onto hydrated WorkspaceThreads for F5 recovery. */
export function attachLiveFilingsToThreads(
  threads: WorkspaceThread[],
  rows: readonly ThreadFilingLinkRow[],
  filings: readonly LiveBatchFilingLike[],
): WorkspaceThread[] {
  if (filings.length === 0) return threads;
  const rowFilingByThread = new Map(rows.map((r) => [r.id, r.filingId ?? null]));
  return threads.map((t) => {
    const rowFilingId = rowFilingByThread.get(t.id);
    const match = filings.find((f) => {
      if (f.status === 'Completed' && t.messagesLoaded && t.messages.some((m) => m.id === `msg-batch-${f.id}`)) {
        return false;
      }
      if (rowFilingId && f.id === rowFilingId) return true;
      const details =
        f.transactionDetails && typeof f.transactionDetails === 'object'
          ? (f.transactionDetails as Record<string, unknown>)
          : null;
      if (details?.threadId === t.id) return true;
      return Boolean(t.eveSessionId && details?.eveSessionId === t.eveSessionId);
    });
    if (!match) return t;
    const details =
      match.transactionDetails && typeof match.transactionDetails === 'object'
        ? (match.transactionDetails as Record<string, unknown>)
        : null;
    const totalItems = typeof details?.totalItems === 'number' ? details.totalItems : 0;
    return {
      ...t,
      activeBatchJob: {
        filingId: match.id,
        fileName:
          typeof details?.fileName === 'string' && details.fileName.trim()
            ? details.fileName
            : match.referenceId,
        totalItems,
        status: match.status ?? 'In progress',
      },
    };
  });
}
