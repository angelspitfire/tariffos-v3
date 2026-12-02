'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRealtime } from 'inngest/react';
import { applyApprovalPolicyToEnvelope } from '@tariffos/agent/client';
import type { ApprovalWorkflowMode, JurisdictionConfig } from '@tariffos/shared-types';
import { batchChannel, type BatchProgressEvent } from '@/lib/inngest/channels';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { formatBatchCompletionFeedbackMessage } from './batch-completion-message';
import { fetchBatchRealtimeToken, fetchBatchResult, submitBatchFile } from './batch-client';
import type { WorkspaceMessage, WorkspaceToast } from './types';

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

const TERMINAL_HTTP_ERR_RE = /(403|404|no encontrado|forbidden)/i;

/** Coordinates invoice batch jobs, Eve-initiated Inngest v4 Realtime tracking, and F5 recovery. */
export function useBatchJob(params: {
  jurisdiction: JurisdictionConfig;
  deepMode: boolean;
  approvalWorkflowMode?: ApprovalWorkflowMode;
  onBatchCompleted: (message: WorkspaceMessage, targetThreadId?: string | null) => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant']) => void;
}) {
  const [activeJob, setActiveJob] = useState<ActiveBatchJob | null>(null);
  const [submittingJob, setSubmittingJob] = useState<{ fileName: string; startedAt: number } | null>(null);
  const completedFilingRef = useRef<Set<string>>(new Set());
  const dismissedFilingRef = useRef<Set<string>>(new Set());
  const notifiedErrorRef = useRef<Set<string>>(new Set());
  const paramsRef = useRef(params);
  useEffect(() => { paramsRef.current = params; });

  const cloudEnabled = isCloudModeEnabled();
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
        setActiveJob((prev) => (prev?.filingId === job.filingId ? null : prev));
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
      setActiveJob((prev) => (prev?.filingId === job.filingId ? null : prev));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo cargar el expediente del lote.';
      if (!notifiedErrorRef.current.has(job.filingId)) {
        notifiedErrorRef.current.add(job.filingId);
        paramsRef.current.pushToast(msg, 'warning');
      }
      if (TERMINAL_HTTP_ERR_RE.test(msg)) {
        completedFilingRef.current.add(job.filingId);
        setActiveJob((prev) => (prev?.filingId === job.filingId ? null : prev));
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
      setActiveJob(null);
    }
  }, [activeJob, finalizeCompletedBatch, latestProgress, realtime.runStatus]);

  useEffect(() => {
    if (!activeJob || !cloudEnabled) return;
    if (realtime.connectionStatus !== 'error' && realtime.connectionStatus !== 'closed') return;
    const timer = window.setInterval(() => { void finalizeCompletedBatch(activeJob); }, 4_000);
    return () => window.clearInterval(timer);
  }, [activeJob, cloudEnabled, finalizeCompletedBatch, realtime.connectionStatus]);

  const attachBatchJob = useCallback((job: ActiveBatchJob) => {
    if (completedFilingRef.current.has(job.filingId) || dismissedFilingRef.current.has(job.filingId)) return;
    setActiveJob((prev) => (prev?.filingId === job.filingId ? prev : job));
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
          {
            id: `msg-batch-${res.filingId}`,
            role: 'assistant',
            text: formatBatchCompletionFeedbackMessage(envelope, res.fileName),
            createdAt: new Date().toISOString(),
            jurisdictionId: paramsRef.current.jurisdiction.id,
            envelope,
          },
          threadId,
        );
        paramsRef.current.pushToast(`Lote ${res.fileName} procesado (${res.totalItems} ítems).`, 'success');
        return;
      }
      setActiveJob({ filingId: res.filingId, fileName: res.fileName, totalItems: res.totalItems, ...(threadId ? { threadId } : {}) });
      paramsRef.current.pushToast(`Lote ${res.fileName} encolado (${res.totalItems} ítems).`, 'info');
    } catch (err) {
      paramsRef.current.pushToast(err instanceof Error ? err.message : 'Error al subir el lote.', 'warning');
    } finally {
      setSubmittingJob(null);
    }
  }, []);

  const bannerState = useMemo<BatchBannerState | null>(() => {
    if (activeJob) {
      return {
        filingId: activeJob.filingId,
        threadId: activeJob.threadId,
        fileName: activeJob.fileName,
        totalItems: activeJob.totalItems,
        connectionStatus: realtime.connectionStatus,
        progress: latestProgress,
      };
    }
    if (!submittingJob) return null;
    return {
      fileName: submittingJob.fileName,
      totalItems: 0,
      connectionStatus: 'polling',
      progress: {
        filingId: 'inline', stage: 'classifying', label: 'Clasificando lote en modo local…',
        completedItems: 0, totalItems: 0, progressPct: 40, ts: submittingJob.startedAt,
      },
    };
  }, [activeJob, latestProgress, realtime.connectionStatus, submittingJob]);

  const dismissJob = useCallback(() => {
    setActiveJob((prev) => {
      if (prev?.filingId) dismissedFilingRef.current.add(prev.filingId);
      return null;
    });
    setSubmittingJob(null);
  }, []);

  return {
    activeJob,
    isSubmitting: Boolean(submittingJob),
    latestProgress,
    connectionStatus: realtime.connectionStatus,
    bannerState,
    attachBatchJob,
    startBatchUpload,
    dismissJob,
  };
}
