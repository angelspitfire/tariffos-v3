import {
  A2UIBatchManifestComponentSchema,
  A2UIEnvelopeSchema,
  formatHsCode,
  type A2UIBatchItem,
  type A2UIBatchManifestComponent,
  type A2UIEnvelope,
  type ClassificationLinePayload,
  type HitlClarifyingQuestion,
} from '@tariffos/shared-types';
import {
  HITL_CONFIDENCE_THRESHOLD,
  buildMerceologicalSheet,
  evaluateHitlGate,
} from './merceological-hitl.js';
import { buildBatchCandidates, buildPendingMerceologyQuestions } from './merceology-a2ui-bridge.js';
import type { BatchPipelineResult } from './types.js';

export interface MapBatchToA2UIOptions {
  id?: string;
  title?: string;
  documentReference?: string;
  sourceDoc?: string;
  currencyCode?: string;
  confidenceThreshold?: number;
  shipper?: string;
  consignee?: string;
  countryOfOrigin?: string;
  routeOrIncoterm?: string;
  documentDate?: string;
  totalDeclaredValue?: string;
  quantityTextByLineId?: Record<string, string>;
}

const IMPERATIVE_PREFIX = /^(verificar|confirmar|validar|adjuntar|indicar|aclarar|revisar|comprobar)\b/i;
const INTERNAL_REGULATORY_CHECK_RE =
  /arancel oficial|decreto\s*4\.?944|d[ií]gitos nacionales|r[eé]gimen legal.*importaci[oó]n|Verify .+ in official national tariff|Unknown\s*[—-]\s*requerido/i;

function buildItemQuestions(
  line: ClassificationLinePayload,
  gateQuestions: HitlClarifyingQuestion[],
  includeMerceologicalGate: boolean,
): HitlClarifyingQuestion[] {
  const unresolvedQuestions: HitlClarifyingQuestion[] = line.unresolved
    .filter((u) => !u.resolved && !INTERNAL_REGULATORY_CHECK_RE.test(u.item.trim()))
    .map((unres, idx) => {
      const text = unres.item.trim();
      return {
        id: `q-unres-${line.lineId}-${idx + 1}`,
        fieldKey: `unresolved_${idx + 1}`,
        question: IMPERATIVE_PREFIX.test(text) ? text : `Confirmar: ${text}`,
        inputType: 'text',
        placeholder: unres.source,
        critical: true,
      };
    });
  return includeMerceologicalGate ? [...gateQuestions, ...unresolvedQuestions] : unresolvedQuestions;
}

function mapLineToBatchItem(
  line: ClassificationLinePayload,
  index: number,
  options: MapBatchToA2UIOptions,
): A2UIBatchItem {
  const threshold = options.confidenceThreshold ?? HITL_CONFIDENCE_THRESHOLD;
  const isPendingMerceology = line.tierUsed === 'pending_merceology';
  const isMerceologicallyUncertain = isPendingMerceology || line.confidencePct < threshold;
  const needsReview =
    isPendingMerceology ||
    line.tierUsed === 'pre_gate_blocked' ||
    isMerceologicallyUncertain ||
    line.unresolved.some((u) => !u.resolved) ||
    line.flags.some((f) => f.type === 'warn' || f.type === 'blocking');

  const sheet =
    line.merceologicalSheet ??
    buildMerceologicalSheet({ id: `sheet-${line.lineId}`, description: line.product, competingCandidatesCount: line.alternatives.length + 1 });
  const gate = evaluateHitlGate({ sheet, confidencePct: line.confidencePct, confidenceThreshold: threshold, mode: 'batch' });
  const gateOptions = isPendingMerceology ? buildPendingMerceologyQuestions(line) : gate.clarifyingQuestions;
  const clarifyingQuestions = needsReview ? buildItemQuestions(line, gateOptions, isMerceologicallyUncertain) : [];
  const permits = line.flags.map((f) => f.title.match(/OGA Permit:\s*(.+)/i)?.[1]?.trim()).filter((v): v is string => Boolean(v));
  const activeNtm = (line.ntmRequirements ?? []).filter((p) => p.applicability !== 'conditional_exempt');
  const legalRegime = line.ntmRequirements?.length
    ? activeNtm.length > 0
      ? activeNtm.map((p) => `${p.code} (${p.organism})`).join(' / ')
      : 'Libre'
    : permits.length > 0
      ? permits.join(' / ')
      : 'Libre';

  return {
    lineNumber: index + 1,
    description: line.product,
    sourceDoc: options.sourceDoc ?? options.documentReference ?? 'Factura Comercial',
    quantityText: options.quantityTextByLineId?.[line.lineId] ?? '',
    fobValue: line.duties.cif,
    currencyCode: options.currencyCode ?? 'USD',
    hsCode: formatHsCode(line.hsCode),
    adValoremPercent: line.duties.adValoremRate,
    vatPercent: line.duties.ivaRate,
    legalRegime,
    status: needsReview ? 'needs_review' : 'classified',
    workflowItemState: needsReview ? 'proposed_review' : 'classified',
    ...(isPendingMerceology ? { merceologyStatus: 'PENDING_MERCEOLOGY' as const } : {}),
    confidenceLevel: line.confidenceLevel,
    confidencePct: line.confidencePct,
    confidenceReason: line.confidenceReason,
    merceologicalSheet: sheet,
    candidates: buildBatchCandidates(line),
    ...(clarifyingQuestions.length > 0 ? { clarifyingQuestions } : {}),
    ...(line.ntmRequirements?.length ? { ntmRequirements: line.ntmRequirements } : {}),
    ...(line.fiscalProposals?.length ? { fiscalProposals: line.fiscalProposals } : {}),
    rgiPath: line.rgiSteps.map((s) => ({
      rule: s.rule,
      note: s.note,
      items: s.items,
      application: s.items.join('; ') || s.note,
      conclusion: s.conclusion,
    })),
    rejectedAlternatives: line.rejected.map((r) => ({ hsCode: formatHsCode(r.code), reason: r.reason, rule: r.rule })),
    flags: line.flags.map((f) => ({ type: f.type === 'info' ? 'info' : 'warn', title: f.title, text: f.text })),
  };
}

export function mapBatchToA2UIManifest(
  batchResult: BatchPipelineResult,
  options: MapBatchToA2UIOptions = {},
): A2UIBatchManifestComponent {
  return A2UIBatchManifestComponentSchema.parse({
    type: 'batch_manifest',
    id: options.id ?? `batch-${Date.now()}`,
    title: options.title ?? 'Manifiesto de Clasificación en Lote',
    ...(options.documentReference ? { documentReference: options.documentReference } : {}),
    ...(options.documentDate ? { documentDate: options.documentDate } : {}),
    ...(options.shipper ? { shipper: options.shipper } : {}),
    ...(options.consignee ? { consignee: options.consignee } : {}),
    ...(options.countryOfOrigin ? { countryOfOrigin: options.countryOfOrigin } : {}),
    ...(options.routeOrIncoterm ? { routeOrIncoterm: options.routeOrIncoterm } : {}),
    ...(options.totalDeclaredValue ? { totalDeclaredValue: options.totalDeclaredValue } : {}),
    currencyCode: options.currencyCode ?? 'USD',
    items: batchResult.lines.map((line, index) => mapLineToBatchItem(line, index, options)),
  });
}

export function mapBatchToA2UIEnvelope(
  batchResult: BatchPipelineResult,
  options: MapBatchToA2UIOptions = {},
): A2UIEnvelope {
  const manifest = mapBatchToA2UIManifest(batchResult, options);
  const autoClassifiedCount = manifest.items.filter((i) => i.status === 'classified').length;
  const proposedReviewCount = manifest.items.filter((i) => i.status === 'needs_review').length;
  const totalValue = manifest.items.reduce((acc, item) => acc + item.fobValue, 0);
  const avgConfidence = manifest.items.length > 0
    ? Math.round(manifest.items.reduce((acc, item) => acc + (item.confidencePct ?? 0), 0) / manifest.items.length)
    : 0;

  return A2UIEnvelopeSchema.parse({
    assistantMessage: `Lote procesado: ${manifest.items.length} ítems (${autoClassifiedCount} clasificados, ${proposedReviewCount} requieren triage).`,
    classificationStatus: proposedReviewCount > 0 ? 'needs_details' : 'classified',
    workflowState: proposedReviewCount > 0 ? 'proposed_review' : 'classified',
    decision: {
      mode: 'batch',
      outcome: proposedReviewCount > 0 ? 'proposed_review' : 'classified',
      confidencePct: avgConfidence,
      reason: proposedReviewCount > 0
        ? `${proposedReviewCount} ítem(s) requieren confirmación técnica antes del sellado.`
        : 'Todos los ítems del lote superaron el umbral de confianza.',
      missingCriticalFields: [],
      clarifyingQuestions: [],
      autoClassifiedCount,
      proposedReviewCount,
    },
    inlineComponents: [{
      type: 'document_summary',
      id: `doc-summary-${manifest.id}`,
      docTypesDetected: ['commercial_invoice'],
      documentReference: options.documentReference ?? manifest.title,
      ...(options.shipper ? { shipper: options.shipper } : {}),
      ...(options.consignee ? { consignee: options.consignee } : {}),
      ...(options.routeOrIncoterm ? { routeOrIncoterm: options.routeOrIncoterm } : {}),
      ...(options.totalDeclaredValue
        ? { totalDeclaredValue: options.totalDeclaredValue }
        : totalValue > 0
          ? { totalDeclaredValue: `${manifest.currencyCode} ${totalValue.toFixed(2)}` }
          : {}),
      itemsCount: manifest.items.length,
      isBatch: true,
    }],
    canvasComponents: [manifest],
  });
}
