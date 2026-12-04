import type {
  A2UIBatchItem,
  A2UIBatchManifestComponent,
  A2UIDossierComponent,
  A2UIEnvelope,
  A2UIVerdictComponent,
} from '@tariffos/shared-types';

function toConfidenceLevel(raw?: string): 'Alto' | 'Medio' | 'Bajo' | undefined {
  if (raw === 'Alto' || raw === 'Medio' || raw === 'Bajo') return raw;
  return undefined;
}

function envelopeToBatchItem(env: A2UIEnvelope, index: number): A2UIBatchItem {
  const dossier = env.canvasComponents.find((c): c is A2UIDossierComponent => c.type === 'dossier');
  const verdict = env.inlineComponents.find((c): c is A2UIVerdictComponent => c.type === 'verdict');
  const calc = env.canvasComponents.find((c) => c.type === 'calculator');

  const hsCode = dossier?.hsCode ?? verdict?.hsCode ?? '0000.00.00.00';
  const description =
    dossier?.commercialDescription ?? verdict?.description ?? dossier?.title ?? `Ítem ${index + 1}`;
  const needsReview =
    env.classificationStatus !== 'classified' ||
    env.workflowState === 'needs_input' ||
    (dossier?.unresolved?.length ?? 0) > 0 ||
    dossier?.merceologyStatus === 'PENDING_MERCEOLOGY' ||
    dossier?.reviewStatus === 'in_review';

  return {
    lineNumber: index + 1,
    description,
    sourceDoc: 'Extracción en sesión',
    quantityText: '1 u',
    fobValue: 0,
    currencyCode: calc?.type === 'calculator' ? calc.currencyCode : 'USD',
    hsCode,
    adValoremPercent: verdict?.adValoremPercent ?? dossier?.baseAdValoremPercent ?? 0,
    vatPercent: verdict?.vatPercent ?? (calc?.type === 'calculator' ? calc.vatPercent : 16),
    legalRegime:
      verdict?.legalRegimeCode ??
      (dossier?.permits.length ? dossier.permits.map((p) => p.code).join(', ') : 'Libre'),
    status: needsReview ? 'needs_review' : 'classified',
    workflowItemState: needsReview ? 'proposed_review' : 'classified',
    merceologyStatus: dossier?.merceologyStatus,
    confidenceLevel: toConfidenceLevel(dossier?.confidenceLevel ?? verdict?.confidenceLabel),
    confidencePct: dossier?.confidencePct,
    confidenceReason: dossier?.confidenceReason,
    merceologicalSheet: dossier?.merceologicalSheet,
    rgiPath: dossier?.rgiSteps,
    rejectedAlternatives: dossier?.rejectedAlternatives,
    flags: dossier?.flags,
    officialDescription: dossier?.officialDescription,
    statisticalUnit: dossier?.statisticalUnit,
    legalNotes: dossier?.legalNotes,
    technicalSpecs: dossier?.technicalSpecs,
    permits: dossier?.permits,
    unresolved: dossier?.unresolved,
  };
}

/** Promotes 2+ single-item classification envelopes from the same turn into a batch_manifest. */
export function promoteEnvelopesToBatchManifest(
  envelopes: readonly A2UIEnvelope[],
): A2UIEnvelope | null {
  if (envelopes.length < 2) return null;

  const items = envelopes.map((env, idx) => envelopeToBatchItem(env, idx));
  const pendingCount = items.filter((item) => item.status === 'needs_review').length;
  const classifiedCount = items.length - pendingCount;
  const lastEnv = envelopes[envelopes.length - 1]!;

  const batchManifest: A2UIBatchManifestComponent = {
    type: 'batch_manifest',
    id: `batch-promoted-${items.length}`,
    title: `Lote clasificado (${items.length} ítems)`,
    currencyCode: items[0]?.currencyCode ?? 'USD',
    items,
  };

  return {
    assistantMessage:
      lastEnv.assistantMessage ||
      `Se clasificaron ${items.length} ítems (${classifiedCount} clasificados, ${pendingCount} requieren revisión).`,
    classificationStatus: pendingCount > 0 ? 'needs_details' : 'classified',
    workflowState: pendingCount > 0 ? 'proposed_review' : 'classified',
    inlineComponents: [
      {
        type: 'document_summary',
        id: `doc-summary-promoted-${items.length}`,
        docTypesDetected: ['Extracción multi-ítem'],
        documentReference: `Lote de ${items.length} ítems (${classifiedCount} clasificados · ${pendingCount} pendientes)`,
        itemsCount: items.length,
        isBatch: true,
      },
    ],
    canvasComponents: [batchManifest],
  };
}
