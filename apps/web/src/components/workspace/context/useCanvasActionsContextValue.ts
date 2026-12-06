'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { canConfigureApprovalPolicy } from '@tariffos/shared-types';
import { TRIAL_SEAL_BLOCKED_REASON } from '@/lib/workspace/plan-status';
import type { useWorkspaceShellController } from '@/lib/workspace/use-workspace-shell-controller';
import { useIsDesktopLg } from '../hooks/use-is-desktop-lg';
import type { CanvasActionsContextValue } from './CanvasActionsContext';

export type WorkspaceShellController = ReturnType<typeof useWorkspaceShellController>;

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function useCanvasActionsContextValue(
  ctrl: WorkspaceShellController,
): CanvasActionsContextValue {
  const ctrlRef = useRef(ctrl);
  useIsomorphicLayoutEffect(() => {
    ctrlRef.current = ctrl;
  });

  const stableHandlers = useMemo(
    () => ({
      onSelectArtifactTab: (k: string) => ctrlRef.current.canvasCtrl.selectTab(k),
      onCloseArtifactTab: (k: string) => ctrlRef.current.canvasCtrl.closeTab(k),
      onOpenArtifactFromDrawer: (
        ...args: Parameters<CanvasActionsContextValue['onOpenArtifactFromDrawer']>
      ) => ctrlRef.current.canvasCtrl.openFromApp(...args),
      onSelectTab: (t: Parameters<CanvasActionsContextValue['onSelectTab']>[0]) => ctrlRef.current.canvasCtrl.selectKind(t),
      onSelectArtifact: (id: string | null) => ctrlRef.current.canvasCtrl.selectMessage(id),
      onSelectMobilePane: (pane: 'chat' | 'canvas') => {
        if (pane === 'canvas') ctrlRef.current.layout.setCanvasDismissed(false);
        ctrlRef.current.layout.setMobilePane(pane);
      },
      onToggleFullscreen: () => ctrlRef.current.layout.setCanvasFullscreen((p) => !p),
      onToggleFromHeader: () => ctrlRef.current.canvasCtrl.toggleFromHeader(),
      onCloseCanvas: () => ctrlRef.current.closeCanvas(),
      onStartResize: (e: Parameters<CanvasActionsContextValue['onStartResize']>[0]) =>
        ctrlRef.current.layout.handleStartResize(e),
      onResizeKeyDown: (e: Parameters<CanvasActionsContextValue['onResizeKeyDown']>[0]) =>
        ctrlRef.current.layout.handleResizeKeyDown(e),
      onApproveDossier: () => {
        const currentPlan = ctrlRef.current.plan;
        if (currentPlan.isTrial && !currentPlan.isUnlimited) {
          ctrlRef.current.ws.pushToast(TRIAL_SEAL_BLOCKED_REASON, 'info');
          return null;
        }
        return ctrlRef.current.ws.approveActiveDossier(ctrlRef.current.team.role, {
          msgId: ctrlRef.current.canvasCtrl.activeMessageId,
        });
      },
      onRequestDossierReview: (note: string, assignee?: string | null, name?: string) =>
        ctrlRef.current.ws.requestDossierReview(note, assignee, name, ctrlRef.current.canvasCtrl.activeMessageId),
      onReevaluateSpecs: (specs: Parameters<CanvasActionsContextValue['onReevaluateSpecs']>[0]) =>
        void ctrlRef.current.sendToAgent(
          `Reevaluar dictamen con ficha actualizada: ${specs.map((s) => `${s.key}: ${s.value}`).join('; ')}`,
        ),
      onSaveSku: () => ctrlRef.current.ws.saveSkuFromMessage(),
      onSaveSignature: (p: Parameters<CanvasActionsContextValue['onSaveSignature']>[0]) =>
        ctrlRef.current.ws.updateProfile({
          fullName: p.fullName,
          brokerLicense: p.brokerLicense,
          brokerSignatureDataUrl: p.signatureDataUrl,
        }),
      onExportPdf: () => ctrlRef.current.handleExportPdf([...ctrlRef.current.canvasCtrl.activeComponents]),
      onConfirmBatchItem: (
        line: number,
        upd: Parameters<CanvasActionsContextValue['onConfirmBatchItem']>[1],
      ) => ctrlRef.current.ws.confirmBatchItem(line, upd, ctrlRef.current.canvasCtrl.activeMessageId),
      onAdoptCandidate: (cand: Parameters<CanvasActionsContextValue['onAdoptCandidate']>[0]) =>
        ctrlRef.current.ws.adoptCandidate(cand, ctrlRef.current.canvasCtrl.activeMessageId),
      onDecideFiscalProposal: (proposalId: string, decision: 'approved' | 'rejected', lineNumber?: number) =>
        ctrlRef.current.ws.decideFiscalProposal(proposalId, decision, ctrlRef.current.canvasCtrl.activeMessageId, lineNumber),
    }),
    [],
  );

  const { team, ws, layout, canvasCtrl, threadArtifacts, hasCanvas, mobileCanvasLabel } = ctrl;
  const isDesktopLg = useIsDesktopLg();
  const canConfig = canConfigureApprovalPolicy(team.role);
  const activeTab = canvasCtrl.activeTab;
  const activeArtifactId = canvasCtrl.activeMessageId;
  const activeArtifactKey = canvasCtrl.activeArtifact?.key ?? null;

  return useMemo(
    () => ({
      showCanvas: layout.showCanvas,
      hasCanvas,
      isDesktopLg,
      canvasFullscreen: layout.canvasFullscreen,
      mobilePane: layout.mobilePane,
      mobileCanvasLabel,
      chatWidthPct: layout.chatWidthPct,
      activeComponents: canvasCtrl.activeComponents,
      activeTab,
      activeArtifactId,
      canvasArtifacts: canvasCtrl.canvasArtifacts,
      openTabs: canvasCtrl.openTabs,
      activeArtifactKey,
      activePending: canvasCtrl.activePending,
      unseenArtifactKeys: canvasCtrl.unseenKeys,
      readyAlertCount: canvasCtrl.readyAlertCount,
      isGeneratingInCanvas: canvasCtrl.isGeneratingInCanvas,
      threadArtifacts,
      canConfigureApprovalPolicy: canConfig,
      onChangeWorkflowMode: canConfig ? ws.setApprovalWorkflowMode : undefined,
      ...stableHandlers,
    }),
    [
      layout.showCanvas, hasCanvas, isDesktopLg, layout.canvasFullscreen, layout.mobilePane, mobileCanvasLabel,
      layout.chatWidthPct, canvasCtrl.activeComponents, activeTab, activeArtifactId,
      canvasCtrl.canvasArtifacts, canvasCtrl.openTabs, activeArtifactKey, canvasCtrl.activePending,
      canvasCtrl.unseenKeys, canvasCtrl.readyAlertCount, canvasCtrl.isGeneratingInCanvas,
      threadArtifacts, canConfig, ws.setApprovalWorkflowMode, stableHandlers,
    ],
  );
}
