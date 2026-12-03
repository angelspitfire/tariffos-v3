import type {
  A2UIBatchItem,
  A2UICanvasComponent,
  A2UIComparisonCandidate,
  A2UIDossierComponent,
  A2UIEnvelope,
  A2UIMerceologicalSheet,
  DossierApprovalMeta,
  DossierReviewStatus,
} from '@tariffos/shared-types';

export interface DossierOverlayPatch {
  reviewStatus?: DossierReviewStatus;
  approvalMeta?: DossierApprovalMeta;
  adoptedCandidate?: A2UIComparisonCandidate;
  merceologicalSheet?: A2UIMerceologicalSheet;
}

export interface BatchItemOverlayPatch {
  hsCode: string;
  adValoremPercent: number;
  legalRegime: string;
  operatorAnswers: Record<string, string>;
  merceologicalSheet?: A2UIMerceologicalSheet;
  status: 'classified';
  workflowItemState: 'classified';
}

export interface MessageOperatorOverlay {
  dossier?: DossierOverlayPatch;
  batchItems?: Record<number, BatchItemOverlayPatch>;
}

export type ThreadOperatorOverlay = Record<string, MessageOperatorOverlay>;
export type WorkspaceOverlayState = Record<string, ThreadOperatorOverlay>;

function projectDossier(dossier: A2UIDossierComponent, patch: DossierOverlayPatch): A2UIDossierComponent {
  const adopted = patch.adoptedCandidate;
  return {
    ...dossier,
    ...(adopted
      ? {
          hsCode: adopted.hsCode,
          officialDescription: adopted.title,
          confidenceReason: adopted.rgiRationale,
          ...(adopted.confidencePct !== undefined ? { confidencePct: adopted.confidencePct } : {}),
          ...(adopted.confidenceLabel ? { confidenceLevel: adopted.confidenceLabel } : {}),
        }
      : {}),
    ...(patch.reviewStatus ? { reviewStatus: patch.reviewStatus } : {}),
    ...(patch.approvalMeta ? { approvalMeta: patch.approvalMeta } : {}),
    ...(patch.merceologicalSheet
      ? {
          merceologicalSheet: patch.merceologicalSheet,
          technicalSpecs: patch.merceologicalSheet.attributes.map((a) => ({ key: a.label, value: a.value })),
        }
      : {}),
  };
}

function projectCanvasComponent(
  comp: A2UICanvasComponent,
  overlay: MessageOperatorOverlay,
): A2UICanvasComponent {
  if (comp.type === 'dossier' && overlay.dossier) return projectDossier(comp, overlay.dossier);
  if (comp.type === 'comparison' && overlay.dossier?.adoptedCandidate) {
    const adoptedHs = overlay.dossier.adoptedCandidate.hsCode;
    return { ...comp, candidates: comp.candidates.map((c) => ({ ...c, recommended: c.hsCode === adoptedHs })) };
  }
  if (comp.type === 'calculator' && overlay.dossier?.adoptedCandidate) {
    const cand = overlay.dossier.adoptedCandidate;
    return {
      ...comp,
      hsCode: cand.hsCode,
      adValoremPercent: cand.adValoremPercent,
      ...(cand.vatPercent !== undefined ? { vatPercent: cand.vatPercent } : {}),
    };
  }
  if (comp.type === 'batch_manifest' && overlay.batchItems) {
    const patchMap = overlay.batchItems;
    return {
      ...comp,
      items: comp.items.map((item): A2UIBatchItem => (patchMap[item.lineNumber] ? { ...item, ...patchMap[item.lineNumber] } : item)),
    };
  }
  return comp;
}

export function applyOverlayToEnvelope(
  envelope: A2UIEnvelope,
  messageOverlay?: MessageOperatorOverlay,
): A2UIEnvelope {
  if (!messageOverlay) return envelope;
  return {
    ...envelope,
    canvasComponents: envelope.canvasComponents.map((comp) => projectCanvasComponent(comp, messageOverlay)),
  };
}
