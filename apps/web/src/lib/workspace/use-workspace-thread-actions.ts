'use client';

import { canSealDossier, type A2UICanvasComponent, type AgencyRole, type CanvasTabType } from '@tariffos/shared-types';
import { buildWorkspaceInlineActions } from './inline-actions';
import { TRIAL_SEAL_BLOCKED_REASON } from './plan-status';
import { resolveDossierSealState, resolvePersistedDossierComponents } from './seal-state';
import type { WorkspaceMessage } from './types';
import { useSealAndExport } from './use-seal-and-export';
import type { useWorkspaceState } from './use-workspace-state';

interface UseWorkspaceThreadActionsParams {
  ws: ReturnType<typeof useWorkspaceState>;
  role: AgencyRole;
  activeMessages: readonly WorkspaceMessage[];
  clientRef?: string | null;
  onChangeClientRef?: (nextValue: string | null) => void;
  readOnlyReason: string | null;
  isTrialPlan?: boolean;
  showCanvasFor: (
    messageId: string | null,
    tab: CanvasTabType,
    fallbackComponents?: readonly A2UICanvasComponent[],
  ) => void;
  sendToAgent: (prompt: string) => void;
  handleExportPdf: (components?: readonly A2UICanvasComponent[]) => void;
}

function verdictHsCode(message: WorkspaceMessage): string | undefined {
  const verdict = message.envelope?.inlineComponents.find((c) => c.type === 'verdict');
  return verdict && 'hsCode' in verdict ? verdict.hsCode : undefined;
}

/** Inline thread actions (seal from thread, export, SKU, follow-ups) for the workspace shell. */
export function useWorkspaceThreadActions({
  ws, role, activeMessages, clientRef, onChangeClientRef, readOnlyReason, isTrialPlan = false, showCanvasFor, sendToAgent, handleExportPdf,
}: UseWorkspaceThreadActionsParams) {
  const seal = useSealAndExport({
    profile: ws.profile,
    role,
    approveDossier: ws.approveActiveDossier,
    updateProfile: ws.updateProfile,
    pushToast: ws.pushToast,
  });

  const persistedComponentsFor = (message: WorkspaceMessage) => {
    const hsCode = verdictHsCode(message);
    return (hsCode ? resolvePersistedDossierComponents(activeMessages, hsCode) : undefined) ?? message.envelope?.canvasComponents;
  };

  const inlineActions = buildWorkspaceInlineActions({
    onSelectCanvasMessage: showCanvasFor,
    onExportPdf: (msg) => handleExportPdf(persistedComponentsFor(msg)),
    onSaveSku: (msg) => ws.saveSkuFromMessage(msg),
    onClassify: sendToAgent,
    resolveSealState: (hsCode) => resolveDossierSealState(activeMessages, hsCode, ws.profile.approvalWorkflowMode),
    canSeal: !readOnlyReason && !isTrialPlan && canSealDossier(role, ws.profile.approvalWorkflowMode),
    clientRef,
    onChangeClientRef,
    onSealAndExport: (_msg, hsCode) => {
      if (readOnlyReason) { ws.pushToast(readOnlyReason, 'info'); return; }
      if (isTrialPlan) { ws.pushToast(TRIAL_SEAL_BLOCKED_REASON, 'info'); return; }
      seal.sealAndExport(hsCode);
    },
    onRequestReview: (msg) => showCanvasFor(msg.id, 'dossier'),
  });

  return {
    inlineActions,
    signature: { pendingHsCode: seal.pendingSignatureHsCode, save: seal.saveSignatureAndSeal, cancel: seal.cancelSignature },
  };
}
