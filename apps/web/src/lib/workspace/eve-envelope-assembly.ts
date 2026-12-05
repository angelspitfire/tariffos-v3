import {
  A2UIEnvelopeSchema,
  type A2UIBatchManifestComponent,
  type A2UICalculatorComponent,
  type A2UIEnvelope,
  type EveToolResult,
} from '@tariffos/shared-types';
import { promoteEnvelopesToBatchManifest } from './eve-batch-promotion';

export interface EveEnvelopeAccumulator {
  latestEnvelope: A2UIEnvelope | null;
  itemEnvelopes: A2UIEnvelope[];
  latestCalculator: A2UICalculatorComponent | null;
  latestReview: Extract<EveToolResult, { kind: 'dossier_review_patch' }> | null;
  latestBatchManifest: A2UIEnvelope['canvasComponents'][number] | null;
  latestDocSummary: A2UIEnvelope['inlineComponents'][number] | null;
}

export function createEnvelopeAccumulator(): EveEnvelopeAccumulator {
  return {
    latestEnvelope: null,
    itemEnvelopes: [],
    latestCalculator: null,
    latestReview: null,
    latestBatchManifest: null,
    latestDocSummary: null,
  };
}

function mergeClarificationIntoEnvelope(
  base: A2UIEnvelope,
  clarification: A2UIEnvelope,
): A2UIEnvelope {
  const existingIds = new Set(base.inlineComponents.map((c) => c.id));
  const clarificationCards = clarification.inlineComponents.filter((c) => !existingIds.has(c.id));
  return {
    ...base,
    classificationStatus: clarification.classificationStatus,
    workflowState: 'proposed_review',
    inlineComponents: [...base.inlineComponents, ...clarificationCards],
  };
}

function isDistinctItemEnvelope(acc: EveEnvelopeAccumulator, incoming: A2UIEnvelope): boolean {
  const incomingDossier = incoming.canvasComponents.find((c) => c.type === 'dossier');
  if (!incomingDossier || incomingDossier.type !== 'dossier') return false;
  return !acc.itemEnvelopes.some((env) => {
    const existing = env.canvasComponents.find((c) => c.type === 'dossier');
    return existing?.type === 'dossier' && existing.id === incomingDossier.id;
  });
}

export function accumulateEveToolResult(acc: EveEnvelopeAccumulator, parsed: EveToolResult): void {
  if (parsed.kind === 'envelope') {
    const batchComp = parsed.envelope.canvasComponents.find((c) => c.type === 'batch_manifest');
    if (batchComp) acc.latestBatchManifest = batchComp;
    const docComp = parsed.envelope.inlineComponents.find((c) => c.type === 'document_summary');
    if (docComp) acc.latestDocSummary = docComp;

    const isClarificationFollowUp =
      acc.latestEnvelope !== null &&
      parsed.envelope.workflowState === 'needs_input' &&
      !parsed.envelope.canvasComponents.some((c) => c.type === 'dossier');

    if (isClarificationFollowUp && acc.latestEnvelope) {
      acc.latestEnvelope = mergeClarificationIntoEnvelope(acc.latestEnvelope, parsed.envelope);
      return;
    }

    if (isDistinctItemEnvelope(acc, parsed.envelope)) {
      acc.itemEnvelopes.push(parsed.envelope);
    }
    acc.latestEnvelope = parsed.envelope;
  } else if (parsed.kind === 'calculator_patch') {
    acc.latestCalculator = parsed.calculatorComponent;
  } else if (parsed.kind === 'dossier_review_patch') {
    acc.latestReview = parsed;
  }
}

export function finalizeEveEnvelope(acc: EveEnvelopeAccumulator): A2UIEnvelope | null {
  let envelope =
    !acc.latestBatchManifest && acc.itemEnvelopes.length > 1
      ? promoteEnvelopesToBatchManifest(acc.itemEnvelopes)
      : acc.latestEnvelope;

  if (envelope && acc.latestBatchManifest) {
    const hasBatch = envelope.canvasComponents.some((c) => c.type === 'batch_manifest');
    const hasDoc = envelope.inlineComponents.some((c) => c.type === 'document_summary');
    const docSummary =
      acc.latestDocSummary ??
      envelope.inlineComponents.find((c) => c.type === 'document_summary');
    const enrichBatch = (comp: A2UIBatchManifestComponent): A2UIBatchManifestComponent => {
      if (!docSummary || docSummary.type !== 'document_summary') return comp;
      return {
        ...comp,
        documentReference: comp.documentReference ?? docSummary.documentReference,
        shipper: comp.shipper ?? docSummary.shipper,
        consignee: comp.consignee ?? docSummary.consignee,
        routeOrIncoterm: comp.routeOrIncoterm ?? docSummary.routeOrIncoterm,
        totalDeclaredValue: comp.totalDeclaredValue ?? docSummary.totalDeclaredValue,
      };
    };
    envelope = {
      ...envelope,
      inlineComponents:
        !hasDoc && acc.latestDocSummary ? [acc.latestDocSummary, ...envelope.inlineComponents] : envelope.inlineComponents,
      canvasComponents: (hasBatch
        ? envelope.canvasComponents
        : [acc.latestBatchManifest, ...envelope.canvasComponents]
      ).map((c) => (c.type === 'batch_manifest' ? enrichBatch(c) : c)),
    };
  }
  if (acc.latestCalculator) {
    envelope = envelope
      ? { ...envelope, canvasComponents: [...envelope.canvasComponents.filter((c) => c.type !== 'calculator'), acc.latestCalculator] }
      : A2UIEnvelopeSchema.parse({
          assistantMessage: `Liquidación CIF calculada para ${acc.latestCalculator.hsCode}`,
          classificationStatus: 'classified',
          inlineComponents: [],
          canvasComponents: [acc.latestCalculator],
        });
  }
  if (!envelope || !acc.latestReview) return envelope;
  const review = acc.latestReview;
  return {
    ...envelope,
    canvasComponents: envelope.canvasComponents.map((comp) =>
      comp.type === 'dossier'
        ? {
            ...comp,
            reviewStatus: review.reviewStatus,
            agentReviewTrigger: {
              ...(review.invokedBySkill ? { invokedBySkill: review.invokedBySkill } : {}),
              reason: review.reason,
              ...(review.missingFields ? { missingFields: review.missingFields } : {}),
            },
          }
        : comp,
    ),
  };
}
