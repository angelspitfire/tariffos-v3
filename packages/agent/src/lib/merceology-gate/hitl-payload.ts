import type { ClassificationLinePayload } from '@tariffos/shared-types';
import { buildMerceologicalSheet } from '../pipeline/merceological-hitl.js';
import type { InvoiceItemInput, TariffCandidateRecord } from '../pipeline/types.js';
import { evaluateBranchSplitGate } from './branch-split-gate.js';
import { evaluateLexicalMerceologyGuard } from './lexical-merceology-guard.js';
import type { NeedsMerceologyHitlVerdict } from './merceology-gate.schema.js';

/**
 * Builds a structured `ClassificationLinePayload` when the Merceological
 * Sufficiency Gate halts classification prior to Tier 1 / Tier 2 RGI guessing.
 */
export function buildMerceologyHitlPayload(
  item: InvoiceItemInput,
  verdict: NeedsMerceologyHitlVerdict,
): ClassificationLinePayload {
  const firstQuestion = verdict.questions[0];
  return {
    lineId: item.lineId,
    product: item.description,
    hsCode: verdict.safeLockedPrefix ?? '0000.00.00.00',
    officialDescription:
      'Aclaratoria merceológica requerida — información insuficiente para cerrar subpartida sin supuestos',
    originCountry: item.originCountry,
    confidenceLevel: 'Bajo',
    confidencePct: 0,
    confidenceReason: firstQuestion?.question ?? `Bloqueado por insuficiencia merceológica (${verdict.blockingReason})`,
    rgiSteps: [],
    alternatives: [],
    rejected: [],
    flags: [
      {
        type: 'warn',
        title: verdict.blockingReason,
        text: firstQuestion?.question ?? 'Faltan atributos merceológicos discriminantes.',
      },
    ],
    unresolved: verdict.questions.map((q) => ({
      item: q.question,
      source: `Merceological Sufficiency Gate (${q.axis})`,
      resolved: false,
    })),
    duties: {
      cif: item.cifValue,
      adValoremRate: 0,
      arancelAmount: 0,
      ivaRate: 0,
      ivaAmount: 0,
      unit: item.unit ?? 'u',
    },
    tierUsed: 'pending_merceology',
    verifiedAgainstDb: false,
    modelUsed: 'merceology-sufficiency-gate',
    merceologicalSheet: buildMerceologicalSheet({
      description: item.description,
      competingCandidatesCount: verdict.candidateBranchesCount,
    }),
    merceologyGate: {
      status: verdict.status,
      safeLockedPrefix: verdict.safeLockedPrefix,
      blockingReason: verdict.blockingReason,
      missingAxes: verdict.missingAxes,
      requestDatasheetUpload: verdict.requestDatasheetUpload,
      questions: verdict.questions,
    },
  };
}

/** Runs Filter 1 (lexical) + Filter 2 (branch-split) and returns a HITL payload when blocked. */
export async function runMerceologySufficiencyGate(
  item: InvoiceItemInput,
  description: string,
  candidates: TariffCandidateRecord[],
  runStructuredGate?: (prompt: string) => Promise<unknown>,
): Promise<ClassificationLinePayload | null> {
  const lexical = evaluateLexicalMerceologyGuard(description);
  if (lexical) return buildMerceologyHitlPayload(item, lexical);
  const verdict = await evaluateBranchSplitGate({ description, candidates, runStructuredGate });
  return verdict.status === 'NEEDS_MERCEOLOGY_HITL' ? buildMerceologyHitlPayload(item, verdict) : null;
}
