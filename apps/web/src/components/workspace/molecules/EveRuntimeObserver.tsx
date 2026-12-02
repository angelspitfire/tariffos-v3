'use client';

import { useEffect, useRef } from 'react';
import { useAui, useAuiState } from '@assistant-ui/react';
import type { ApprovalWorkflowMode } from '@tariffos/shared-types';
import {
  areLiveRuntimeReportsEqual,
  extractLiveRuntimeReportFromEve,
  type LiveRuntimeReport,
} from '@/lib/workspace/active-task-pool';
import { applyApprovalPolicyToEnvelope } from '@/lib/workspace/dossier-approval-policy';
import {
  arePendingArtifactsEqual,
  type PendingCanvasArtifact,
} from '@/lib/workspace/canvas-streaming';
import { toWorkspaceMessageFromEve } from '@/lib/workspace/eve-message-mapper';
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
  isRunning: false, phaseLabel: '', pendingArtifacts: [], hasFinishedCanvas: false,
};

/**
 * Observes live Eve thread messages, syncs full turns + A2UI envelopes into
 * workspace persistence, emits live Canvas/background task reports, and exposes imperative append.
 */
export function EveRuntimeObserver({
  jurisdictionId, approvalWorkflowMode, onSyncMessages, onEnvelopeDiscovered,
  onStreamingActivity, onRuntimeStatus, onRegisterSend,
}: EveRuntimeObserverProps) {
  const aui = useAui();
  const messages = useAuiState((s) => s.thread.messages);
  const isRunning = useAuiState((s) => s.thread.isRunning);
  const seenEnvelopesRef = useRef<Map<string, string>>(new Map());
  const msgCacheRef = useRef<
    Map<string, { content: unknown; jurisdictionId: string; mode: ApprovalWorkflowMode; normalized: WorkspaceMessage; envSig: string | null }>
  >(new Map());
  const lastSyncSigRef = useRef<string>('');
  const lastPendingRef = useRef<PendingCanvasArtifact[]>([]);
  const lastReportRef = useRef<LiveRuntimeReport | null>(null);
  const onRegisterSendRef = useRef(onRegisterSend);
  const onSyncMessagesRef = useRef(onSyncMessages);
  const onEnvelopeDiscoveredRef = useRef(onEnvelopeDiscovered);
  const onStreamingActivityRef = useRef(onStreamingActivity);
  const onRuntimeStatusRef = useRef(onRuntimeStatus);
  useEffect(() => {
    onRegisterSendRef.current = onRegisterSend;
    onSyncMessagesRef.current = onSyncMessages;
    onEnvelopeDiscoveredRef.current = onEnvelopeDiscovered;
    onStreamingActivityRef.current = onStreamingActivity;
    onRuntimeStatusRef.current = onRuntimeStatus;
  });

  useEffect(() => {
    const report = extractLiveRuntimeReportFromEve(messages, isRunning);
    if (!arePendingArtifactsEqual(lastPendingRef.current, report.pendingArtifacts)) {
      lastPendingRef.current = report.pendingArtifacts;
      onStreamingActivityRef.current?.(report.pendingArtifacts);
    }
    if (!lastReportRef.current || !areLiveRuntimeReportsEqual(lastReportRef.current, report)) {
      lastReportRef.current = report;
      onRuntimeStatusRef.current?.(report);
    }
  }, [isRunning, messages]);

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

  useEffect(() => {
    if (messages.length === 0) return;

    const mappedAll: WorkspaceMessage[] = [];
    let latestCanvasMsgId: string | null = null;

    for (const msg of messages) {
      if (msg.role !== 'user' && msg.role !== 'assistant') continue;
      const cached = msgCacheRef.current.get(msg.id);
      let normalized: WorkspaceMessage;
      let envSig: string | null = null;
      if (
        cached &&
        cached.content === msg.content &&
        cached.jurisdictionId === jurisdictionId &&
        cached.mode === approvalWorkflowMode
      ) {
        normalized = cached.normalized;
        envSig = cached.envSig;
      } else {
        const mapped = toWorkspaceMessageFromEve({
          id: msg.id,
          role: msg.role,
          createdAt: msg.createdAt,
          content: msg.content,
          jurisdictionId,
        });
        normalized = mapped.envelope
          ? {
              ...mapped,
              envelope: applyApprovalPolicyToEnvelope(mapped.envelope, approvalWorkflowMode),
            }
          : mapped;
        envSig = normalized.role === 'assistant' && normalized.envelope
          ? JSON.stringify(normalized.envelope)
          : null;
        msgCacheRef.current.set(msg.id, {
          content: msg.content,
          jurisdictionId,
          mode: approvalWorkflowMode,
          normalized,
          envSig,
        });
      }

      if (normalized.role === 'assistant' && normalized.envelope && envSig) {
        if (seenEnvelopesRef.current.get(normalized.id) !== envSig) {
          seenEnvelopesRef.current.set(normalized.id, envSig);
          onEnvelopeDiscoveredRef.current?.(normalized);
        }
        if (normalized.envelope.canvasComponents.length > 0) {
          latestCanvasMsgId = normalized.id;
        }
      }

      if (normalized.text || normalized.envelope) {
        mappedAll.push(normalized);
      }
    }

    const syncMessages = onSyncMessagesRef.current;
    if (!syncMessages || mappedAll.length === 0) return;
    if (isRunning && !latestCanvasMsgId) return;

    // During streaming, skip text-delta churn so tokens never trigger repeated persistence loops.
    const sig = JSON.stringify([
      isRunning ? 'streaming' : 'settled',
      ...mappedAll.map((m) => [
        m.id,
        m.role,
        ...(isRunning ? [] : [m.text]),
        m.envelope?.classificationStatus ?? null,
        m.envelope?.canvasComponents.map((c) =>
          c.type === 'dossier' ? `${c.id}:${c.reviewStatus}` : c.id,
        ) ?? [],
      ]),
    ]);
    if (sig === lastSyncSigRef.current) return;
    lastSyncSigRef.current = sig;
    syncMessages(mappedAll, isRunning ? null : latestCanvasMsgId);
  }, [approvalWorkflowMode, isRunning, jurisdictionId, messages]);

  return null;
}
