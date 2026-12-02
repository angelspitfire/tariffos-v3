import {
  formatHsCode,
  type A2UIComparisonCandidate,
  type A2UIRejectedAlternative,
  type A2UIRgiPathStep,
} from '@tariffos/shared-types';

export interface RgiDivergingBranch {
  hsCode: string;
  title?: string;
  rule: string;
  reason: string;
  probabilityPct?: number;
  candidate?: A2UIComparisonCandidate;
}

export interface RgiDiagramStepNode {
  index: number;
  rule: string;
  note?: string;
  application: string;
  conclusion?: string;
  isWinningPath: true;
  divergingBranches: RgiDivergingBranch[];
}

export interface RgiDiagramModel {
  winningCode: string;
  winningProbabilityPct?: number;
  steps: RgiDiagramStepNode[];
}

function normalizeHs(code: string): string {
  return code.replace(/[\s.-]/g, '').trim();
}

function extractRuleNumber(text?: string): string | null {
  if (!text) return null;
  const match = /(?:RGI|Regla)\s*([1-6])/i.exec(text);
  return match?.[1] ?? null;
}

function resolveBranchStepIndex(
  ruleHint: string | undefined,
  steps: readonly A2UIRgiPathStep[],
): number {
  if (steps.length === 0) return 0;
  const targetNum = extractRuleNumber(ruleHint);
  if (targetNum) {
    const matched = steps.findIndex((s) => extractRuleNumber(s.rule) === targetNum);
    if (matched >= 0) return matched;
  }
  return steps.length - 1;
}

/**
 * Builds a structured RGI decision-tree model with the highest-probability winning spine
 * and deduplicated diverging alternative/discarded branches anchored to their divergence rule.
 */
export function buildRgiDiagramModel(params: {
  hsCode: string;
  confidencePct?: number;
  rgiSteps: readonly A2UIRgiPathStep[];
  candidates?: readonly A2UIComparisonCandidate[];
  rejectedAlternatives?: readonly A2UIRejectedAlternative[];
}): RgiDiagramModel {
  const { hsCode, confidencePct, rgiSteps, candidates = [], rejectedAlternatives = [] } = params;
  const formattedWinning = formatHsCode(hsCode);
  const winningNorm = normalizeHs(formattedWinning);
  const recommendedCand = candidates.find(
    (c) => c.recommended || normalizeHs(formatHsCode(c.hsCode)) === winningNorm,
  );
  const winningProbabilityPct = confidencePct ?? recommendedCand?.confidencePct;

  const steps: RgiDiagramStepNode[] = rgiSteps.map((step, index) => ({
    index,
    rule: step.rule,
    ...(step.note ? { note: step.note } : {}),
    application: step.application,
    ...(step.conclusion ? { conclusion: step.conclusion } : {}),
    isWinningPath: true,
    divergingBranches: [],
  }));

  if (steps.length === 0) {
    return { winningCode: formattedWinning, winningProbabilityPct, steps };
  }

  const seenCodes = new Set<string>([winningNorm]);

  for (const cand of candidates) {
    const cleanCode = formatHsCode(cand.hsCode);
    const norm = normalizeHs(cleanCode);
    if (cand.recommended || seenCodes.has(norm)) continue;
    seenCodes.add(norm);
    const stepIdx = resolveBranchStepIndex(cand.rgiRationale, rgiSteps);
    steps[stepIdx]?.divergingBranches.push({
      hsCode: cleanCode,
      title: cand.title,
      rule: extractRuleNumber(cand.rgiRationale) ? `RGI ${extractRuleNumber(cand.rgiRationale)}` : 'Alternativa',
      reason: cand.cons || cand.whyNot || cand.rgiRationale,
      ...(cand.confidencePct !== undefined ? { probabilityPct: cand.confidencePct } : {}),
      candidate: { ...cand, hsCode: cleanCode },
    });
  }

  for (const rej of rejectedAlternatives) {
    const cleanCode = formatHsCode(rej.hsCode);
    const norm = normalizeHs(cleanCode);
    if (seenCodes.has(norm)) continue;
    seenCodes.add(norm);
    const stepIdx = resolveBranchStepIndex(rej.rule, rgiSteps);
    steps[stepIdx]?.divergingBranches.push({
      hsCode: cleanCode,
      ...(rej.title ? { title: rej.title } : {}),
      rule: rej.rule || 'Descartada',
      reason: rej.reason,
    });
  }

  for (const step of steps) {
    step.divergingBranches.sort((a, b) => (b.probabilityPct ?? -1) - (a.probabilityPct ?? -1));
  }

  return { winningCode: formattedWinning, winningProbabilityPct, steps };
}
