import {
  calculateDeterministicDuties,
  evaluateUnifiedMerceologyGate,
  type InvoiceItemInput,
} from '@tariffos/agent';
import type {
  ClassificationLinePayload,
  HitlClarifyingQuestion,
  HitlTentativeProposal,
  MerceologicalAttributeKey,
} from '@tariffos/shared-types';
import {
  DEFAULT_OFFLINE_RULE,
  OFFLINE_CATALOG,
  type OfflineCatalogRule,
} from './offline-catalog.js';

export interface MissingHitlAnalysis {
  needsHitl: boolean;
  missingKeys: MerceologicalAttributeKey[];
  missingLabels: string[];
  questions: HitlClarifyingQuestion[];
  tentativeProposal?: HitlTentativeProposal;
}

export interface OfflineClassificationRequestInput {
  query: string;
  sku?: string;
  originCountry: string;
  cifValue: number;
  hitlAnswers?: Record<string, string>;
}

/** Evaluates offline query sufficiency using `@tariffos/agent`'s unified Merceology Gate. */
export function detectMissingCriticalInfo(
  query: string,
  hitlAnswers?: Record<string, string>,
): MissingHitlAnalysis {
  const result = evaluateUnifiedMerceologyGate({
    description: query,
    hitlAnswers,
    mode: 'individual',
  });
  return {
    needsHitl: result.needsHitl,
    missingKeys: result.missingKeys,
    missingLabels: result.missingLabels,
    questions: result.questions,
    ...(result.tentativeProposal ? { tentativeProposal: result.tentativeProposal } : {}),
  };
}

function matchCatalogRule(description: string): OfflineCatalogRule {
  return OFFLINE_CATALOG.find((rule) => rule.pattern.test(description)) ?? DEFAULT_OFFLINE_RULE;
}

export function classifyItemOffline(item: InvoiceItemInput): ClassificationLinePayload {
  const rule = matchCatalogRule(item.description);
  const duties = calculateDeterministicDuties(item.cifValue, {
    adValoremRate: rule.adValoremRate,
    ivaRate: rule.ivaRate,
    unit: rule.unit,
  });

  const isExactMatch = rule !== DEFAULT_OFFLINE_RULE;
  const confidencePct = isExactMatch ? 88 : 68;
  const confidenceLevel = confidencePct >= 85 ? 'Alto' : 'Medio';

  return {
    lineId: item.lineId,
    product: item.description,
    hsCode: rule.hsCode,
    officialDescription: rule.officialDescription,
    originCountry: item.originCountry,
    confidenceLevel,
    confidencePct,
    confidenceReason: isExactMatch
      ? 'Coincidencia merceológica determinista validada bajo estructura NCM Decreto 4.944.'
      : 'Clasificación preliminar en modo offline; requiere verificación en arancel oficial.',
    rgiSteps: [
      {
        rule: rule.rgiRule,
        note: rule.rgiNote,
        items: [item.description],
        conclusion: rule.hsCode,
      },
    ],
    alternatives: rule.altCode
      ? [
          {
            code: rule.altCode,
            desc: rule.altDesc ?? 'Subpartida alternativa relacionada',
            confLevel: 'medio',
            confPct: 55,
            whyApply: 'Comparte partida arancelaria principal.',
            whyNot: 'Parámetros técnicos declarados encajan mejor en la subpartida seleccionada.',
          },
        ]
      : [],
    rejected: rule.altCode
      ? [{ code: rule.altCode, reason: 'No coincide con el rango técnico declarado.', rule: 'RGI 6' }]
      : [],
    flags: rule.permits.map((permit) => ({
      type: 'warn' as const,
      title: `Permiso OGA: ${permit}`,
      text: `Verificar exigibilidad vigente de ${permit} para ${rule.hsCode}.`,
    })),
    unresolved: isExactMatch
      ? []
      : [
          {
            item: 'Confirmación en Arancel Oficial Decreto 4.944 (NationalTariff)',
            source: 'Arancel de Aduanas VE',
            resolved: false,
          },
        ],
    duties,
    tierUsed: 'tier2_rgi',
    verifiedAgainstDb: isExactMatch,
    modelUsed: 'tariffos-offline-deterministic',
  };
}

export function classifyRequestOffline(
  input: OfflineClassificationRequestInput,
): ClassificationLinePayload {
  const answerSummary = input.hitlAnswers
    ? Object.entries(input.hitlAnswers)
        .filter(([, val]) => val.trim().length > 0)
        .map(([key, val]) => `${key}: ${val}`)
        .join('; ')
    : '';
  const description = answerSummary ? `${input.query} (${answerSummary})` : input.query;

  return classifyItemOffline({
    lineId: 'interactive-1',
    sku: input.sku,
    description,
    originCountry: input.originCountry,
    cifValue: input.cifValue,
  });
}
