'use client';

import { useEffect, useEffectEvent, useRef } from 'react';
import { useAui, useAuiState } from '@assistant-ui/react';
import type { ApprovalWorkflowMode } from '@tariffos/shared-types';
import {
  areLiveRuntimeReportsEqual,
  extractLiveRuntimeReportFromEve,
  type LiveRuntimeReport,
} from '@/lib/workspace/active-task-pool';
import {
  arePendingArtifactsEqual,
  type PendingCanvasArtifact,
} from '@/lib/workspace/canvas-streaming';
import {
  collectEveObserverSyncBatch,
  type EveObserverCachedMsg,
} from '@/lib/workspace/eve-observer-sync';
import type { WorkspaceMessage } from '@/lib/workspace/types';

export interface EveRuntimeObserverProps {
  jurisdictionId: string;
  approvalWorkflowMode: ApprovalWorkflowMode;
  onSyncMessages?: (messages: WorkspaceMessage[], latestCanvasMsgId: string | null) => void;
  onEnvelopeDiscovered?: (message: WorkspaceMessage) => void;
  onStreamingActivity?: (pending: PendingCanvasArtifact[]) => void;
  onRuntimeStatus?: (report: LiveRuntimeReport) => void;
  onRegisterSend: (sendFn: ((text: string) => void) | null) => void;
}

const IDLE_REPORT: LiveRuntimeReport = {
  isRunning: false,
  phaseLabel: '',
  pendingArtifacts: [],
  hasFinishedCanvas: false,
};

/**
 * Subscribes to the Eve assistant-ui thread store, forwards live Canvas/task reports,
 * syncs settled A2UI turns into workspace persistence, and registers imperative append.
 */
export function EveRuntimeObserver({
  jurisdictionId,
  approvalWorkflowMode,
  onSyncMessages,
  onEnvelopeDiscovered,
  onStreamingActivity,
  onRuntimeStatus,
  onRegisterSend,
}: EveRuntimeObserverProps) {
  const aui = useAui();
  const messages = useAuiState((s) => s.thread.messages);
  const isRunning = useAuiState((s) => s.thread.isRunning);
  const seenEnvelopesRef = useRef<Map<string, string>>(new Map());
  const msgCacheRef = useRef<Map<string, EveObserverCachedMsg>>(new Map());
  const lastSyncSigRef = useRef<string>('');
  const lastPendingRef = useRef<PendingCanvasArtifact[]>([]);
  const lastReportRef = useRef<LiveRuntimeReport | null>(null);
  const onRegisterSendRef = useRef(onRegisterSend);
  const onStreamingActivityRef = useRef(onStreamingActivity);
  const onRuntimeStatusRef = useRef(onRuntimeStatus);
  useEffect(() => {
    onRegisterSendRef.current = onRegisterSend;
    onStreamingActivityRef.current = onStreamingActivity;
    onRuntimeStatusRef.current = onRuntimeStatus;
  });

  const syncFromStore = useEffectEvent(
    (
      nextMessages: typeof messages,
      nextIsRunning: boolean,
    ) => {
      const report = extractLiveRuntimeReportFromEve(nextMessages, nextIsRunning);
      if (!arePendingArtifactsEqual(lastPendingRef.current, report.pendingArtifacts)) {
        lastPendingRef.current = report.pendingArtifacts;
        onStreamingActivity?.(report.pendingArtifacts);
      }
      if (!lastReportRef.current || !areLiveRuntimeReportsEqual(lastReportRef.current, report)) {
        lastReportRef.current = report;
        onRuntimeStatus?.(report);
      }

      if (nextMessages.length === 0) return;

      const batch = collectEveObserverSyncBatch({
        messages: nextMessages,
        isRunning: nextIsRunning,
        jurisdictionId,
        approvalWorkflowMode,
        msgCache: msgCacheRef.current,
        seenEnvelopes: seenEnvelopesRef.current,
      });

      for (const envMsg of batch.newEnvelopes) {
        onEnvelopeDiscovered?.(envMsg);
      }

      if (!onSyncMessages || batch.mappedAll.length === 0) return;
      if (nextIsRunning && !batch.latestCanvasMsgId) return;
      if (batch.signature === lastSyncSigRef.current) return;

      lastSyncSigRef.current = batch.signature;
      onSyncMessages(batch.mappedAll, nextIsRunning ? null : batch.latestCanvasMsgId);
    },
  );

  useEffect(() => {
    // Intentional @assistant-ui/react store bridge: useAuiState must live inside AssistantRuntimeProvider
    // while workspace shell persistence/Canvas state lives above it (aui.subscribe misses child thread scope).
    // react-doctor-disable-next-line react-doctor/no-pass-data-to-parent
    syncFromStore(messages, isRunning);
  }, [messages, isRunning, approvalWorkflowMode, jurisdictionId]);

  useEffect(
    () => () => {
      if (lastPendingRef.current.length > 0) {
        lastPendingRef.current = [];
        onStreamingActivityRef.current?.([]);
      }
      if (lastReportRef.current?.isRunning) {
        lastReportRef.current = IDLE_REPORT;
        onRuntimeStatusRef.current?.(IDLE_REPORT);
      }
    },
    [],
  );

  useEffect(() => {
    onRegisterSendRef.current((text: string) => {
      const clean = text.trim();
      if (!clean) return;
      aui.thread.append({ role: 'user', content: [{ type: 'text', text: clean }] });
    });
    return () => onRegisterSendRef.current(null);
  }, [aui]);

  return null;
}
