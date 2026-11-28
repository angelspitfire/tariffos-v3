import type {
  A2UICanvasComponent,
  A2UIDossierComponent,
  ApprovalWorkflowMode,
} from '@tariffos/shared-types';
import { resolveInitialDossierReview } from './dossier-approval-policy';
import type { WorkspaceMessage } from './types';

export interface DossierSealState {
  status: 'draft_ai' | 'in_review' | 'approved';
  approvedBy?: string;
  brokerLicense?: string;
  approvedAt?: string;
}

function findDossier(message: WorkspaceMessage, hsCode: string): A2UIDossierComponent | undefined {
  return message.envelope?.canvasComponents.find(
    (c): c is A2UIDossierComponent => c.type === 'dossier' && c.hsCode === hsCode,
  );
}

/** Last persisted message whose envelope carries a dossier for the given HS code. */
export function findDossierMessage(
  messages: readonly WorkspaceMessage[],
  hsCode: string,
): WorkspaceMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message && findDossier(message, hsCode)) return message;
  }
  return undefined;
}

export function resolvePersistedDossierComponents(
  messages: readonly WorkspaceMessage[],
  hsCode: string,
): readonly A2UICanvasComponent[] | undefined {
  return findDossierMessage(messages, hsCode)?.envelope?.canvasComponents;
}

export function resolveDossierSealState(
  messages: readonly WorkspaceMessage[],
  hsCode: string,
  workflowMode: ApprovalWorkflowMode,
): DossierSealState | undefined {
  const message = findDossierMessage(messages, hsCode);
  const dossier = message ? findDossier(message, hsCode) : undefined;
  if (!dossier) return undefined;
  const resolved = resolveInitialDossierReview(dossier, workflowMode);
  const meta = resolved.approvalMeta;
  return {
    status: resolved.reviewStatus ?? 'draft_ai',
    ...(meta?.approvedBy ? { approvedBy: meta.approvedBy } : {}),
    ...(meta?.brokerLicense ? { brokerLicense: meta.brokerLicense } : {}),
    ...(meta?.updatedAt ? { approvedAt: meta.updatedAt } : {}),
  };
}
