'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { A2UICanvasComponent, CanvasTabType } from '@tariffos/shared-types';
import { extractCanvasArtifacts, mapCanvasTabToArtifactKind, type CanvasArtifactKind } from './canvas-artifacts';
import type { PendingCanvasArtifact } from './canvas-streaming';
import { resolveDefaultCanvasTab, resolveEffectiveCanvasTab } from './canvas-tabs';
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
  pushToast: (title: string, variant?: WorkspaceToast['variant'], action?: ToastActionOptions) => void;
}

/** Coordinates multi-tab Canvas state (live + settled) as single Canvas source of truth. */
export function useWorkspaceCanvasController({
  threadId, messages, pendingArtifacts = [], fallbackComponents, canvasVisible, autoOpenCanvas,
  onOpenCanvas, onCloseCanvas, pushToast,
}: UseWorkspaceCanvasControllerParams) {
  const canvasArtifacts = useMemo(() => extractCanvasArtifacts(messages), [messages]);
  const [tabOverride, setTabOverride] = useState<{
    threadId: string | null;
    tab: CanvasTabType;
    components?: readonly A2UICanvasComponent[];
  } | null>(null);
  const openFromAppRef = useRef<(messageId: string | null, kind: CanvasArtifactKind) => void>(() => {});

  const tabs = useCanvasTabs({
    threadId, artifacts: canvasArtifacts, pendingArtifacts, canvasVisible, autoOpenCanvas, onOpenCanvas,
    onAllTabsClosed: onCloseCanvas,
    onArtifactReadyAlert: (art) => {
      setTabOverride(null);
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
  const scopedOverrideObj =
    tabOverride && (tabOverride.threadId === threadId || tabOverride.threadId === null)
      ? tabOverride
      : null;
  const activeComponents = useMemo(
    () =>
      scopedOverrideObj?.components ??
      (activeMessageId ? messages.find((m) => m.id === activeMessageId)?.envelope?.canvasComponents : undefined) ??
      fallbackComponents,
    [activeMessageId, fallbackComponents, messages, scopedOverrideObj],
  );
  const scopedOverride = scopedOverrideObj?.tab ?? null;
  const activeTab = resolveEffectiveCanvasTab(
    activeComponents,
    scopedOverride ?? tabs.activeArtifact?.kind ?? resolveDefaultCanvasTab(activeComponents),
  );

  const openFromApp = useCallback((messageId: string | null, kind: CanvasArtifactKind) => {
    setTabOverride(null);
    tabs.openArtifact(messageId, kind);
  }, [tabs]);
  useEffect(() => {
    openFromAppRef.current = openFromApp;
  }, [openFromApp]);

  const selectTab = useCallback((key: string) => {
    setTabOverride(null);
    tabs.selectTab(key);
  }, [tabs]);

  const closeTab = useCallback((key: string) => {
    setTabOverride(null);
    tabs.closeTab(key);
  }, [tabs]);

  const selectKind = useCallback((tab: CanvasTabType) => {
    const kind = mapCanvasTabToArtifactKind(tab);
    const hasMatch = canvasArtifacts.some((a) => a.kind === kind && (!activeMessageId || a.messageId === activeMessageId));
    if (hasMatch) {
      setTabOverride(null);
      tabs.openArtifact(activeMessageId, kind);
    } else {
      setTabOverride((prev) => ({
        threadId,
        tab,
        ...(prev?.threadId === threadId && prev.components ? { components: prev.components } : {}),
      }));
    }
  }, [activeMessageId, canvasArtifacts, tabs, threadId]);

  const selectMessage = useCallback((messageId: string | null) => {
    if (!messageId) return;
    const match =
      canvasArtifacts.find((a) => a.messageId === messageId && a.isPrimary) ??
      canvasArtifacts.find((a) => a.messageId === messageId);
    if (match) openFromApp(match.messageId, match.kind);
  }, [canvasArtifacts, openFromApp]);

  const showCanvasFor = useCallback(
    (
      messageId: string | null,
      tab: CanvasTabType,
      fallbackComps?: readonly A2UICanvasComponent[],
    ) => {
      const kind = mapCanvasTabToArtifactKind(tab);
      const hasTarget =
        (messageId ? canvasArtifacts.some((a) => a.messageId === messageId && a.kind === kind) : false) ||
        canvasArtifacts.some((a) => a.kind === kind) ||
        canvasArtifacts.length > 0;
      if (hasTarget) {
        openFromApp(messageId, kind);
        return;
      }
      if (fallbackComps && fallbackComps.length > 0) {
        setTabOverride({ threadId, tab, components: fallbackComps });
        onOpenCanvas();
      }
    },
    [canvasArtifacts, onOpenCanvas, openFromApp, threadId],
  );

  const toggleFromHeader = useCallback(() => {
    if (canvasVisible) onCloseCanvas();
    else tabs.reopenFromHeader();
  }, [canvasVisible, onCloseCanvas, tabs]);

  return {
    canvasArtifacts, openTabs: tabs.openTabs, activeArtifact: tabs.activeArtifact, activePending,
    isGeneratingInCanvas: pendingArtifacts.length > 0, activeComponents, activeMessageId, activeTab,
    unseenKeys: tabs.unseenKeys, readyAlertCount: tabs.readyAlertCount,
    selectTab, closeTab, selectKind, selectMessage, openFromApp, showCanvasFor, toggleFromHeader,
  };
}
