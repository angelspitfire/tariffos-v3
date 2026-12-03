import {
  formatHsCode,
  type A2UIEnvelope,
  type A2UIInlineComponent,
  type BatchItemCandidate,
  type ClassificationLinePayload,
  type HitlClarifyingQuestion,
} from '@tariffos/shared-types';
import {
  buildDossierComponent,
  extractPermitsFromFlags,
  type MapPayloadToA2UIOptions,
} from './a2ui-mapper-helpers.js';
import { buildMerceologicalSheet } from './merceological-hitl.js';

export function buildBatchCandidates(line: ClassificationLinePayload): BatchItemCandidate[] {
  return [
    {
      hsCode: formatHsCode(line.hsCode),
      title: line.officialDescription,
      adValoremPercent: line.duties.adValoremRate,
      vatPercent: line.duties.ivaRate,
      legalRegime: 'Principal',
      confidenceLevel: line.confidenceLevel,
      confidencePct: line.confidencePct,
      whyApply: line.confidenceReason,
      whyNot: '— (Clasificación sugerida)',
      recommended: true,
    },
    ...line.alternatives.map((alt) => ({
      hsCode: formatHsCode(alt.code),
      title: alt.desc,
      adValoremPercent: line.duties.adValoremRate,
      vatPercent: line.duties.ivaRate,
      legalRegime: 'Alternativa',
      confidenceLevel: (alt.confLevel === 'alto' ? 'Alto' : alt.confLevel === 'medio' ? 'Medio' : 'Bajo') as 'Alto' | 'Medio' | 'Bajo',
      confidencePct: alt.confPct,
      whyApply: alt.whyApply,
      whyNot: alt.whyNot,
      recommended: false,
    })),
  ];
}

export function buildPendingMerceologyQuestions(
  line: ClassificationLinePayload,
): HitlClarifyingQuestion[] {
  const gateQuestions = line.merceologyGate?.questions ?? [];
  return gateQuestions.map((q) => ({
    id: q.id,
    fieldKey: q.id,
    question: q.question,
    inputType: q.options.length > 0 ? 'select' : 'text',
    ...(q.options.length > 0 ? { options: q.options.map((o) => o.label) } : {}),
    critical: true,
  }));
}

export function buildPendingMerceologyEnvelope(
  payload: ClassificationLinePayload,
  options: MapPayloadToA2UIOptions = {},
): A2UIEnvelope {
  const sheet =
    options.merceologicalSheet ??
    payload.merceologicalSheet ??
    buildMerceologicalSheet({ description: payload.product });
  const gate = payload.merceologyGate;
  const gateQuestions = gate?.questions ?? [];
  const permits = extractPermitsFromFlags(payload);

  const inlineComponents: A2UIInlineComponent[] = [
    {
      type: 'merceological_sheet',
      id: `ms-${payload.lineId}`,
      mode: 'hitl_validation',
      title: 'Ficha Merceológica — Validación HITL',
      subtitle:
        gate?.safeLockedPrefix
          ? `Prefijo seguro: ${gate.safeLockedPrefix}. Confirma los atributos discriminantes para cerrar subpartida.`
          : 'Completa los parámetros merceológicos discriminantes para clasificar sin supuestos.',
      sheet,
      allowWebEnrich: true,
    },
  ];

  if (gateQuestions.length > 0) {
    inlineComponents.push({
      type: 'questionnaire',
      id: `q-${payload.lineId}`,
      title: 'Aclaratoria merceológica requerida',
      fields: gateQuestions.map((q) => ({
        id: q.id,
        label: q.question,
        fieldType: q.options.length > 0 ? 'select' : 'text',
        ...(q.options.length > 0 ? { options: q.options.map((o) => o.label) } : {}),
      })),
    });
  }

  const dossier = {
    ...buildDossierComponent(payload, permits, options, true),
    reviewStatus: 'in_review' as const,
    merceologyStatus: 'PENDING_MERCEOLOGY' as const,
    merceologicalSheet: sheet,
    agentReviewTrigger: {
      invokedBySkill: 'merceology_sufficiency_gate',
      reason: payload.confidenceReason,
      ...(gate?.missingAxes.length ? { missingFields: gate.missingAxes } : {}),
    },
  };

  return {
    assistantMessage: `BORRADOR — ${payload.confidenceReason} Selecciona una opción o adjunta ficha técnica para completar la clasificación.`,
    classificationStatus: 'needs_details',
    workflowState: 'needs_input',
    inlineComponents,
    canvasComponents: [dossier],
    merceologicalSheet: sheet,
    ...(options.reasoningDepth ? { reasoningDepth: options.reasoningDepth } : {}),
  };
}
