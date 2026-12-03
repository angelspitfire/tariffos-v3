'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { A2UICanvasComponent, CanvasTabType } from '@tariffos/shared-types';
import { extractCanvasArtifacts, mapCanvasTabToArtifactKind, type CanvasArtifactKind } from './canvas-artifacts';
import type { PendingCanvasArtifact } from './canvas-streaming';
import type { WorkspaceMessage, WorkspaceToast } from './types';
import { useCanvasTabs } from './use-canvas-tabs';

export interface ToastActionOptions {
  actionLabel: string;
  onAction: () => void;
  durationMs?: number;
}

interface UseWorkspaceCanvasControllerParams {
  threadId: string | null;
  messages: readonly WorkspaceMessage[];
  pendingArtifacts?: readonly PendingCanvasArtifact[];
  fallbackComponents: readonly A2UICanvasComponent[];
  canvasVisible: boolean;
  autoOpenCanvas: boolean;
  onOpenCanvas: () => void;
  onCloseCanvas: () => void;
  setSelectedCanvasMsgId: (id: string | null) => void;
  setActiveTab: (tab: CanvasTabType) => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant'], action?: ToastActionOptions) => void;
}

/** Coordinates multi-tab Canvas state (live + settled), drawer opening, and ready alerts. */
export function useWorkspaceCanvasController({
  threadId, messages, pendingArtifacts = [], fallbackComponents, canvasVisible, autoOpenCanvas,
  onOpenCanvas, onCloseCanvas, setSelectedCanvasMsgId, setActiveTab, pushToast,
}: UseWorkspaceCanvasControllerParams) {
  const canvasArtifacts = useMemo(() => extractCanvasArtifacts(messages), [messages]);
  const openFromAppRef = useRef<(messageId: string | null, kind: CanvasArtifactKind) => void>(() => {});

  const tabs = useCanvasTabs({
    threadId, artifacts: canvasArtifacts, pendingArtifacts, canvasVisible, autoOpenCanvas, onOpenCanvas,
    onAllTabsClosed: onCloseCanvas,
    onArtifactReadyAlert: (art) => {
      if (!canvasVisible || !autoOpenCanvas) {
        pushToast(`${art.kindLabel} listo en el Canvas.`, 'info', {
          actionLabel: 'Abrir',
          onAction: () => openFromAppRef.current(art.messageId, art.kind),
          durationMs: 4500,
        });
      } else {
        pushToast(`${art.kindLabel} listo en el Canvas.`, 'success');
      }
    },
  });

  const activeMessageId = tabs.activeArtifact && !tabs.activeArtifact.pending ? tabs.activeArtifact.messageId : null;
  const activePending = tabs.activeArtifact?.pending
    ? (pendingArtifacts.find((p) => p.key === tabs.activeArtifact?.key) ?? null)
    : null;
  const activeComponents = useMemo(
    () => (activeMessageId ? messages.find((m) => m.id === activeMessageId)?.envelope?.canvasComponents : undefined) ?? fallbackComponents,
    [activeMessageId, fallbackComponents, messages],
  );

  const openFromApp = useCallback((messageId: string | null, kind: CanvasArtifactKind) => {
    tabs.openArtifact(messageId, kind);
    if (messageId) setSelectedCanvasMsgId(messageId);
    setActiveTab(kind);
  }, [setActiveTab, setSelectedCanvasMsgId, tabs]);
  useEffect(() => {
    openFromAppRef.current = openFromApp;
  }, [openFromApp]);

  const selectTab = useCallback((key: string) => {
    tabs.selectTab(key);
    const target = canvasArtifacts.find((a) => a.key === key);
    if (target) {
      setSelectedCanvasMsgId(target.messageId);
      setActiveTab(target.kind);
    }
  }, [canvasArtifacts, setActiveTab, setSelectedCanvasMsgId, tabs]);

  const closeTab = useCallback((key: string) => {
    const prevTabs = tabs.openTabs;
    const idx = prevTabs.findIndex((t) => t.key === key);
    tabs.closeTab(key);
    if (idx !== -1 && tabs.activeArtifact?.key === key) {
      const remaining = prevTabs.filter((t) => t.key !== key);
      const next = remaining[idx - 1] ?? remaining[idx] ?? null;
      setSelectedCanvasMsgId(next && !next.pending ? next.messageId : null);
      if (next && !next.pending) setActiveTab(next.kind);
    }
  }, [setActiveTab, setSelectedCanvasMsgId, tabs]);

  const showCanvasFor = useCallback((messageId: string | null, tab: CanvasTabType) => {
    openFromApp(messageId, mapCanvasTabToArtifactKind(tab));
  }, [openFromApp]);

  const toggleFromHeader = useCallback(() => {
    if (canvasVisible) onCloseCanvas();
    else tabs.reopenFromHeader();
  }, [canvasVisible, onCloseCanvas, tabs]);

  return {
    canvasArtifacts, openTabs: tabs.openTabs, activeArtifact: tabs.activeArtifact, activePending,
    isGeneratingInCanvas: pendingArtifacts.length > 0, activeComponents, activeMessageId,
    unseenKeys: tabs.unseenKeys, readyAlertCount: tabs.readyAlertCount,
    selectTab, closeTab, openFromApp, showCanvasFor, toggleFromHeader,
  };
}
