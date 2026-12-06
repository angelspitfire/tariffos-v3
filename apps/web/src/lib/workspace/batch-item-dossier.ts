import type {
  A2UIBatchItem,
  A2UIBatchManifestComponent,
  A2UIDossierComponent,
  JurisdictionConfig,
} from '@tariffos/shared-types';

/** Projects a single batch manifest item into a standalone Dossier component for detail inspection. */
export function batchItemToDossier(
  item: A2UIBatchItem,
  manifest: A2UIBatchManifestComponent,
  jurisdiction: JurisdictionConfig,
): A2UIDossierComponent {
  const missingFromQuestions = (item.clarifyingQuestions ?? []).map((q) => q.question);
  const unresolved = item.unresolved?.length ? item.unresolved : missingFromQuestions;
  const needsReview = item.status === 'needs_review';

  const baseSpecs = item.technicalSpecs ?? [];
  const hasQtySpec = baseSpecs.some((s) => /cantidad/i.test(s.key));
  const hasValueSpec = baseSpecs.some((s) => /fob|cif|valor/i.test(s.key));
  const economicSpecs = [
    ...baseSpecs,
    ...(!hasQtySpec && item.quantityText.trim() ? [{ key: 'Cantidad', value: item.quantityText.trim() }] : []),
    ...(!hasValueSpec && item.fobValue > 0
      ? [{ key: 'Valor FOB / Factura', value: `${item.currencyCode} ${item.fobValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }]
      : []),
  ];

  return {
    type: 'dossier',
    id: `${manifest.id}-line-${item.lineNumber}`,
    title: `Dictamen Línea #${item.lineNumber}${item.skuOrRef ? ` · ${item.skuOrRef}` : ''}`,
    hsCode: item.hsCode,
    commercialDescription: item.description,
    officialDescription: item.officialDescription ?? item.description,
    jurisdictionName: `${jurisdiction.country} (${jurisdiction.authority})`,
    statisticalUnit: item.statisticalUnit,
    baseAdValoremPercent: item.adValoremPercent,
    confidenceLevel: item.confidenceLevel,
    confidencePct: item.confidencePct,
    confidenceReason: item.confidenceReason,
    rgiSteps: item.rgiPath ?? [],
    legalNotes: item.legalNotes ?? [],
    technicalSpecs: economicSpecs,
    permits: item.ntmRequirements ?? item.permits ?? [],
    ...(item.fiscalProposals?.length ? { fiscalProposals: item.fiscalProposals } : {}),
    rejectedAlternatives: item.rejectedAlternatives,
    flags: item.flags,
    unresolved: unresolved.length > 0 ? unresolved : undefined,
    merceologicalSheet: item.merceologicalSheet,
    merceologyStatus: item.merceologyStatus,
    reviewStatus: needsReview ? 'in_review' : 'draft_ai',
    agentReviewTrigger: needsReview
      ? {
          invokedBySkill: 'Triaje de Lote',
          reason: item.confidenceReason ?? 'Ítem pendiente de confirmación o datos técnicos faltantes.',
          ...(unresolved.length > 0 ? { missingFields: unresolved } : {}),
        }
      : undefined,
  };
}
