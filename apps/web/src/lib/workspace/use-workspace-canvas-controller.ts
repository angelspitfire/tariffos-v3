'use client';

import { useCallback, useMemo } from 'react';
import type { A2UICanvasComponent, CanvasTabType } from '@tariffos/shared-types';
import { extractCanvasArtifacts, mapCanvasTabToArtifactKind, type CanvasArtifactKind } from './canvas-artifacts';
import type { WorkspaceMessage, WorkspaceToast } from './types';
import { useCanvasTabs } from './use-canvas-tabs';

interface UseWorkspaceCanvasControllerParams {
  threadId: string | null;
  messages: readonly WorkspaceMessage[];
  fallbackComponents: readonly A2UICanvasComponent[];
  canvasVisible: boolean;
  autoOpenCanvas: boolean;
  onOpenCanvas: () => void;
  onCloseCanvas: () => void;
  setSelectedCanvasMsgId: (id: string | null) => void;
  setActiveTab: (tab: CanvasTabType) => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant']) => void;
}

/** Coordinates multi-tab Canvas state, drawer opening, and ready alerts for a thread. */
export function useWorkspaceCanvasController({
  threadId, messages, fallbackComponents, canvasVisible, autoOpenCanvas,
  onOpenCanvas, onCloseCanvas, setSelectedCanvasMsgId, setActiveTab, pushToast,
}: UseWorkspaceCanvasControllerParams) {
  const canvasArtifacts = useMemo(() => extractCanvasArtifacts(messages), [messages]);
  const tabs = useCanvasTabs({
    threadId, artifacts: canvasArtifacts, canvasVisible, autoOpenCanvas, onOpenCanvas,
    onAllTabsClosed: onCloseCanvas,
    onArtifactReadyAlert: (art) => { if (!autoOpenCanvas) pushToast(`${art.kindLabel} listo en el Canvas.`, 'info'); },
  });

  const activeMessageId = tabs.activeArtifact?.messageId ?? null;
  const activeComponents = useMemo(
    () => (activeMessageId ? messages.find((m) => m.id === activeMessageId)?.envelope?.canvasComponents : undefined) ?? fallbackComponents,
    [activeMessageId, fallbackComponents, messages],
  );

  const openFromApp = useCallback((messageId: string | null, kind: CanvasArtifactKind) => {
    tabs.openArtifact(messageId, kind);
    if (messageId) setSelectedCanvasMsgId(messageId);
    setActiveTab(kind);
  }, [setActiveTab, setSelectedCanvasMsgId, tabs]);

  const showCanvasFor = useCallback((messageId: string | null, tab: CanvasTabType) => {
    openFromApp(messageId, mapCanvasTabToArtifactKind(tab));
  }, [openFromApp]);

  const toggleFromHeader = useCallback(() => {
    if (canvasVisible) onCloseCanvas();
    else tabs.reopenFromHeader();
  }, [canvasVisible, onCloseCanvas, tabs]);

  return {
    canvasArtifacts, openTabs: tabs.openTabs, activeArtifact: tabs.activeArtifact,
    activeComponents, activeMessageId, unseenKeys: tabs.unseenKeys, readyAlertCount: tabs.readyAlertCount,
    selectTab: tabs.selectTab, closeTab: tabs.closeTab, openFromApp, showCanvasFor, toggleFromHeader,
  };
}
