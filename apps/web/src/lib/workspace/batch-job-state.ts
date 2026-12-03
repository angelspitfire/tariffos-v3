import type { useRealtime } from 'inngest/react';
import type { BatchProgressEvent } from '@/lib/inngest/channels';

export interface ActiveBatchJob {
  filingId: string;
  fileName: string;
  totalItems: number;
  threadId?: string | null;
}

export interface BatchBannerState {
  filingId?: string;
  threadId?: string | null;
  fileName: string;
  totalItems: number;
  connectionStatus: ReturnType<typeof useRealtime>['connectionStatus'] | 'polling';
  progress: BatchProgressEvent | null;
}

export function omitBatchJob(
  prev: Record<string, ActiveBatchJob>,
  filingId: string,
): Record<string, ActiveBatchJob> {
  if (!(filingId in prev)) return prev;
  const next = { ...prev };
  delete next[filingId];
  return next;
}

export function selectPrimaryBatchJob(
  jobList: readonly ActiveBatchJob[],
  activeThreadId?: string | null,
): ActiveBatchJob | null {
  if (jobList.length === 0) return null;
  if (activeThreadId) {
    const matched = jobList.find((j) => j.threadId === activeThreadId);
    if (matched) return matched;
  }
  return jobList[jobList.length - 1] ?? null;
}

export function buildBatchBannerStates(params: {
  jobList: readonly ActiveBatchJob[];
  activeFilingId: string | null;
  connectionStatus: ReturnType<typeof useRealtime>['connectionStatus'];
  latestProgress: BatchProgressEvent | null;
  submittingJob: { fileName: string; startedAt: number } | null;
}): BatchBannerState[] {
  if (params.jobList.length > 0) {
    return params.jobList.map((job) => ({
      filingId: job.filingId,
      threadId: job.threadId,
      fileName: job.fileName,
      totalItems: job.totalItems,
      connectionStatus: job.filingId === params.activeFilingId ? params.connectionStatus : 'polling',
      progress: job.filingId === params.activeFilingId ? params.latestProgress : null,
    }));
  }
  if (!params.submittingJob) return [];
  return [{
    fileName: params.submittingJob.fileName,
    totalItems: 0,
    connectionStatus: 'polling',
    progress: {
      filingId: 'inline',
      stage: 'classifying',
      label: 'Clasificando lote en modo local…',
      completedItems: 0,
      totalItems: 0,
      progressPct: 40,
      ts: params.submittingJob.startedAt,
    },
  }];
}
