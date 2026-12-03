import type {
  A2UIMerceologicalSheet,
  HitlClarifyingQuestion,
  HitlTentativeProposal,
  MerceologicalAttributeKey,
} from '@tariffos/shared-types';
import {
  buildMerceologicalSheet,
  evaluateHitlGate,
  type HitlGateResult,
} from '../pipeline/merceological-hitl.js';
import { evaluateLexicalMerceologyGuard } from './lexical-merceology-guard.js';
import type {
  DiscriminatingQuestion,
  MerceologyBlockingReason,
  NeedsMerceologyHitlVerdict,
} from './merceology-gate.schema.js';

export interface UnifiedMerceologyGateInput {
  description: string;
  sheet?: A2UIMerceologicalSheet;
  confidencePct?: number;
  confidenceThreshold?: number;
  hitlAnswers?: Record<string, string>;
  competingCandidatesCount?: number;
  topCandidate?: HitlTentativeProposal;
  mode?: 'individual' | 'batch' | 'offline';
}

export interface UnifiedMerceologyGateResult {
  needsHitl: boolean;
  blockingReason: MerceologyBlockingReason | 'MISSING_CRITICAL_SPECS' | 'LOW_CONFIDENCE' | null;
  sheet: A2UIMerceologicalSheet;
  missingKeys: MerceologicalAttributeKey[];
  missingLabels: string[];
  questions: HitlClarifyingQuestion[];
  lexicalVerdict?: NeedsMerceologyHitlVerdict;
  hitlGate?: HitlGateResult;
  tentativeProposal?: HitlTentativeProposal;
}

const ELECTRIC_MOTOR_REGEX = /\b(motor|motores)\b/i;
const COMBUSTION_MOTOR_REGEX = /\b(di[eé]sel|gasolina|combusti[oó]n(?:\s+interna)?)\b/i;
const MOTOR_POWER_VOLTAGE_REGEX =
  /\b\d+(?:[.,]\d+)?\s*(?:w|watts?|kw|mw|hp|cv|kva|v|vac|vdc|voltios?)\b/i;
const OFFLINE_SUFFICIENT_CONFIDENCE_PCT = 100;
const OFFLINE_MOTOR_REQUIRED_KEYS = new Set<MerceologicalAttributeKey>([
  'especificaciones_tecnicas',
  'principio_funcionamiento',
]);

const DEFAULT_MOTOR_TENTATIVE_PROPOSAL: HitlTentativeProposal = {
  hsCode: '8501.52.10.00',
  title: 'Motores de corriente alterna polifásicos (>750 W a 75 kW)',
  confidencePct: 62,
  reason: 'La subpartida 8501.xx depende directamente de potencia (W/kW) y tipo de corriente.',
};

/** Converts a Merceology Gate discriminating question into canonical UI HitlClarifyingQuestion. */
export function toHitlClarifyingQuestion(
  q: Pick<DiscriminatingQuestion, 'id' | 'question' | 'options'> & { axis: string; allowCustomTextOrDatasheet?: boolean },
): HitlClarifyingQuestion {
  return {
    id: q.id,
    fieldKey: q.axis,
    question: q.question,
    inputType: q.options.length > 0 ? 'select' : 'text',
    ...(q.options.length > 0 ? { options: q.options.map((o) => o.label) } : {}),
    critical: true,
  };
}

/**
 * Unified Merceological Gate evaluator combining lexical traps, merceological
 * sheet attribute evaluation, and offline motor heuristics into one contract.
 */
export function evaluateUnifiedMerceologyGate(
  input: UnifiedMerceologyGateInput,
): UnifiedMerceologyGateResult {
  const sheet =
    input.sheet ??
    buildMerceologicalSheet({
      description: input.description,
      competingCandidatesCount: input.competingCandidatesCount,
    });

  const hasAnswers = Boolean(
    input.hitlAnswers && Object.values(input.hitlAnswers).some((val) => val.trim().length > 0),
  );
  if (hasAnswers) {
    return {
      needsHitl: false,
      blockingReason: null,
      sheet,
      missingKeys: [],
      missingLabels: [],
      questions: [],
    };
  }

  const lexical = evaluateLexicalMerceologyGuard(input.description);
  if (lexical) {
    return {
      needsHitl: true,
      blockingReason: lexical.blockingReason,
      sheet,
      missingKeys: sheet.missingCriticalKeys,
      missingLabels: sheet.missingCriticalLabels,
      questions: lexical.questions.map(toHitlClarifyingQuestion),
      lexicalVerdict: lexical,
    };
  }

  const isElectricMotor =
    ELECTRIC_MOTOR_REGEX.test(input.description) && !COMBUSTION_MOTOR_REGEX.test(input.description);
  if (input.mode === 'offline' && !isElectricMotor) {
    return { needsHitl: false, blockingReason: null, sheet, missingKeys: [], missingLabels: [], questions: [] };
  }

  const offlineNeedsPowerSpec =
    input.mode === 'offline' && isElectricMotor && !MOTOR_POWER_VOLTAGE_REGEX.test(input.description);
  const offlineMissingKeys: MerceologicalAttributeKey[] = sheet.missingCriticalKeys.filter((k) =>
    OFFLINE_MOTOR_REQUIRED_KEYS.has(k),
  );
  if (offlineNeedsPowerSpec && !offlineMissingKeys.includes('especificaciones_tecnicas')) {
    offlineMissingKeys.unshift('especificaciones_tecnicas');
  }

  const effectiveSheet =
    input.mode === 'offline'
      ? {
          ...sheet,
          missingCriticalKeys: offlineMissingKeys,
          missingCriticalLabels: offlineMissingKeys.map(
            (key) => sheet.attributes.find((a) => a.key === key)?.label ?? key,
          ),
        }
      : sheet;

  const motorTentative =
    !input.topCandidate && isElectricMotor
      ? DEFAULT_MOTOR_TENTATIVE_PROPOSAL
      : input.topCandidate;

  const hitlGate = evaluateHitlGate({
    sheet: effectiveSheet,
    confidencePct:
      input.mode === 'offline' && effectiveSheet.missingCriticalKeys.length === 0
        ? OFFLINE_SUFFICIENT_CONFIDENCE_PCT
        : input.confidencePct,
    confidenceThreshold: input.confidenceThreshold,
    topCandidate: motorTentative,
    mode: input.mode === 'batch' ? 'batch' : 'individual',
  });

  const needsHitl =
    input.mode === 'offline'
      ? hitlGate.needsInput && hitlGate.clarifyingQuestions.length > 0
      : hitlGate.needsInput;
  const blockingReason = !needsHitl
    ? null
    : hitlGate.clarifyingQuestions.length > 0
      ? 'MISSING_CRITICAL_SPECS'
      : 'LOW_CONFIDENCE';
  return {
    needsHitl,
    blockingReason,
    sheet,
    missingKeys: hitlGate.clarifyingQuestions.map((q) => q.fieldKey as MerceologicalAttributeKey),
    missingLabels: hitlGate.missingCriticalFields,
    questions: hitlGate.clarifyingQuestions,
    hitlGate,
    ...(needsHitl && hitlGate.tentativeProposal ? { tentativeProposal: hitlGate.tentativeProposal } : {}),
  };
}
