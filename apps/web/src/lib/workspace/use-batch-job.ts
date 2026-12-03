'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRealtime } from 'inngest/react';
import { applyApprovalPolicyToEnvelope } from '@tariffos/agent/client';
import type { ApprovalWorkflowMode, JurisdictionConfig } from '@tariffos/shared-types';
import { batchChannel, type BatchProgressEvent } from '@/lib/inngest/channels';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { formatBatchCompletionFeedbackMessage } from './batch-completion-message';
import { fetchBatchRealtimeToken, fetchBatchResult, submitBatchFile } from './batch-client';
import {
  buildBatchBannerStates,
  omitBatchJob,
  selectPrimaryBatchJob,
  type ActiveBatchJob,
  type BatchBannerState,
} from './batch-job-state';
import type { WorkspaceMessage, WorkspaceToast } from './types';

export type { ActiveBatchJob, BatchBannerState };

const TERMINAL_HTTP_ERR_RE = /(403|404|no encontrado|forbidden)/i;

/** Coordinates concurrent invoice batch jobs, Eve-initiated Inngest v4 Realtime tracking, and F5 recovery. */
export function useBatchJob(params: {
  jurisdiction: JurisdictionConfig;
  deepMode: boolean;
  approvalWorkflowMode?: ApprovalWorkflowMode;
  activeThreadId?: string | null;
  onBatchCompleted: (message: WorkspaceMessage, targetThreadId?: string | null) => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant']) => void;
}) {
  const [activeJobsByFilingId, setActiveJobsByFilingId] = useState<Record<string, ActiveBatchJob>>({});
  const [submittingJob, setSubmittingJob] = useState<{ fileName: string; startedAt: number } | null>(null);
  const completedFilingRef = useRef<Set<string>>(new Set());
  const dismissedFilingRef = useRef<Set<string>>(new Set());
  const notifiedErrorRef = useRef<Set<string>>(new Set());
  const paramsRef = useRef(params);
  useEffect(() => { paramsRef.current = params; });

  const cloudEnabled = isCloudModeEnabled();
  const jobList = useMemo(() => Object.values(activeJobsByFilingId), [activeJobsByFilingId]);
  const activeJob = useMemo(() => selectPrimaryBatchJob(jobList, params.activeThreadId), [jobList, params.activeThreadId]);
  const activeFilingId = activeJob?.filingId ?? null;
  const resolveToken = useCallback(() => fetchBatchRealtimeToken(activeFilingId!), [activeFilingId]);

  const realtime = useRealtime({
    channel: activeFilingId ? batchChannel(activeFilingId) : undefined,
    topics: ['progress'] as const,
    token: activeFilingId ? resolveToken : undefined,
    enabled: Boolean(activeFilingId && cloudEnabled),
    autoCloseOnTerminal: true,
  });

  const latestProgress: BatchProgressEvent | null = realtime.messages.byTopic.progress?.data ?? null;

  const finalizeCompletedBatch = useCallback(async (job: ActiveBatchJob) => {
    if (completedFilingRef.current.has(job.filingId)) return;
    try {
      const res = await fetchBatchResult(job.filingId);
      if (res.status === 'Failed') {
        completedFilingRef.current.add(job.filingId);
        paramsRef.current.pushToast(`Falló el procesamiento de ${job.fileName}.`, 'warning');
        setActiveJobsByFilingId((prev) => omitBatchJob(prev, job.filingId));
        return;
      }
      if (res.status !== 'Completed' || !res.envelope) return;
      completedFilingRef.current.add(job.filingId);
      const envelope = applyApprovalPolicyToEnvelope(res.envelope, paramsRef.current.approvalWorkflowMode);
      paramsRef.current.onBatchCompleted(
        {
          id: `msg-batch-${job.filingId}`,
          role: 'assistant',
          text: formatBatchCompletionFeedbackMessage(envelope, job.fileName),
          createdAt: new Date().toISOString(),
          jurisdictionId: paramsRef.current.jurisdiction.id,
          envelope,
        },
        job.threadId,
      );
      paramsRef.current.pushToast(`Lote ${job.fileName} completado (${res.totalLines} ítems).`, 'success');
      setActiveJobsByFilingId((prev) => omitBatchJob(prev, job.filingId));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo cargar el expediente del lote.';
      if (!notifiedErrorRef.current.has(job.filingId)) {
        notifiedErrorRef.current.add(job.filingId);
        paramsRef.current.pushToast(msg, 'warning');
      }
      if (TERMINAL_HTTP_ERR_RE.test(msg)) {
        completedFilingRef.current.add(job.filingId);
        setActiveJobsByFilingId((prev) => omitBatchJob(prev, job.filingId));
      }
    }
  }, []);

  useEffect(() => {
    if (!activeJob) return;
    if (latestProgress?.stage === 'completed' || realtime.runStatus === 'completed') {
      void finalizeCompletedBatch(activeJob);
      return;
    }
    if (latestProgress?.stage === 'failed' || realtime.runStatus === 'failed') {
      completedFilingRef.current.add(activeJob.filingId);
      paramsRef.current.pushToast(latestProgress?.error ?? `Falló el procesamiento de ${activeJob.fileName}.`, 'warning');
      setActiveJobsByFilingId((prev) => omitBatchJob(prev, activeJob.filingId));
    }
  }, [activeJob, finalizeCompletedBatch, latestProgress, realtime.runStatus]);

  useEffect(() => {
    if (jobList.length === 0 || !cloudEnabled) return;
    const pollActivePrimary = realtime.connectionStatus === 'error' || realtime.connectionStatus === 'closed';
    const pollTargets = jobList.filter((j) => j.filingId !== activeFilingId || pollActivePrimary);
    if (pollTargets.length === 0) return;
    const timer = window.setInterval(() => {
      for (const target of pollTargets) void finalizeCompletedBatch(target);
    }, 4_000);
    return () => window.clearInterval(timer);
  }, [activeFilingId, cloudEnabled, finalizeCompletedBatch, jobList, realtime.connectionStatus]);

  const attachBatchJob = useCallback((job: ActiveBatchJob) => {
    if (completedFilingRef.current.has(job.filingId) || dismissedFilingRef.current.has(job.filingId)) return;
    setActiveJobsByFilingId((prev) => (prev[job.filingId] ? prev : { ...prev, [job.filingId]: job }));
    if (cloudEnabled) void finalizeCompletedBatch(job);
  }, [cloudEnabled, finalizeCompletedBatch]);

  const startBatchUpload = useCallback(async (file: File, threadId?: string | null) => {
    setSubmittingJob({ fileName: file.name, startedAt: Date.now() });
    try {
      const res = await submitBatchFile({ file, countryCode: paramsRef.current.jurisdiction.countryCode, deepMode: paramsRef.current.deepMode });
      if (!res.queued && res.envelope) {
        completedFilingRef.current.add(res.filingId);
        const envelope = applyApprovalPolicyToEnvelope(res.envelope, paramsRef.current.approvalWorkflowMode);
        paramsRef.current.onBatchCompleted(
          { id: `msg-batch-${res.filingId}`, role: 'assistant', text: formatBatchCompletionFeedbackMessage(envelope, res.fileName), createdAt: new Date().toISOString(), jurisdictionId: paramsRef.current.jurisdiction.id, envelope },
          threadId,
        );
        paramsRef.current.pushToast(`Lote ${res.fileName} procesado (${res.totalItems} ítems).`, 'success');
        return;
      }
      const nextJob: ActiveBatchJob = { filingId: res.filingId, fileName: res.fileName, totalItems: res.totalItems, ...(threadId ? { threadId } : {}) };
      setActiveJobsByFilingId((prev) => ({ ...prev, [res.filingId]: nextJob }));
      paramsRef.current.pushToast(`Lote ${res.fileName} encolado (${res.totalItems} ítems).`, 'info');
    } catch (err) {
      paramsRef.current.pushToast(err instanceof Error ? err.message : 'Error al subir el lote.', 'warning');
    } finally {
      setSubmittingJob(null);
    }
  }, []);

  const bannerStates = useMemo(
    () => buildBatchBannerStates({ jobList, activeFilingId, connectionStatus: realtime.connectionStatus, latestProgress, submittingJob }),
    [activeFilingId, jobList, latestProgress, realtime.connectionStatus, submittingJob],
  );
  const bannerState = useMemo<BatchBannerState | null>(
    () => (activeJob ? (bannerStates.find((b) => b.filingId === activeJob.filingId) ?? null) : (bannerStates[0] ?? null)),
    [activeJob, bannerStates],
  );

  const dismissJob = useCallback((filingId?: string) => {
    const targetId = filingId ?? activeFilingId;
    if (targetId) {
      dismissedFilingRef.current.add(targetId);
      setActiveJobsByFilingId((prev) => omitBatchJob(prev, targetId));
    }
    setSubmittingJob(null);
  }, [activeFilingId]);

  return {
    activeJob, activeJobsByFilingId, isSubmitting: Boolean(submittingJob), latestProgress,
    connectionStatus: realtime.connectionStatus, bannerState, bannerStates, attachBatchJob, startBatchUpload, dismissJob,
  };
}
