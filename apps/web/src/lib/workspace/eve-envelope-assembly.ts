import {
  A2UIEnvelopeSchema,
  type A2UICalculatorComponent,
  type A2UIEnvelope,
  type EveToolResult,
} from '@tariffos/shared-types';

export interface EveEnvelopeAccumulator {
  latestEnvelope: A2UIEnvelope | null;
  latestCalculator: A2UICalculatorComponent | null;
  latestReview: Extract<EveToolResult, { kind: 'dossier_review_patch' }> | null;
  latestBatchManifest: A2UIEnvelope['canvasComponents'][number] | null;
  latestDocSummary: A2UIEnvelope['inlineComponents'][number] | null;
}

export function createEnvelopeAccumulator(): EveEnvelopeAccumulator {
  return {
    latestEnvelope: null,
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

export function accumulateEveToolResult(acc: EveEnvelopeAccumulator, parsed: EveToolResult): void {
  if (parsed.kind === 'envelope') {
    const batchComp = parsed.envelope.canvasComponents.find((c) => c.type === 'batch_manifest');
    if (batchComp) acc.latestBatchManifest = batchComp;
    const docComp = parsed.envelope.inlineComponents.find((c) => c.type === 'document_summary');
    if (docComp) acc.latestDocSummary = docComp;
    acc.latestEnvelope =
      acc.latestEnvelope && parsed.envelope.workflowState === 'needs_input'
        ? mergeClarificationIntoEnvelope(acc.latestEnvelope, parsed.envelope)
        : parsed.envelope;
  } else if (parsed.kind === 'calculator_patch') {
    acc.latestCalculator = parsed.calculatorComponent;
  } else if (parsed.kind === 'dossier_review_patch') {
    acc.latestReview = parsed;
  }
}

export function finalizeEveEnvelope(acc: EveEnvelopeAccumulator): A2UIEnvelope | null {
  let envelope = acc.latestEnvelope;
  if (envelope && acc.latestBatchManifest) {
    const hasBatch = envelope.canvasComponents.some((c) => c.type === 'batch_manifest');
    const hasDoc = envelope.inlineComponents.some((c) => c.type === 'document_summary');
    envelope = {
      ...envelope,
      inlineComponents:
        !hasDoc && acc.latestDocSummary ? [acc.latestDocSummary, ...envelope.inlineComponents] : envelope.inlineComponents,
      canvasComponents: hasBatch
        ? envelope.canvasComponents
        : [acc.latestBatchManifest, ...envelope.canvasComponents],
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
