import { describe, expect, it } from 'vitest';
import { evaluateBranchSplitGate } from './branch-split-gate.js';
import { evaluateLexicalMerceologyGuard } from './lexical-merceology-guard.js';
import { UnclassifiableTrapCaseSchema } from './merceology-gate.schema.js';
import { scoreTrapCase, summarizeTrapScores } from './score-trap-case.js';
import { UNCLASSIFIABLE_TRAP_CASES } from './trap-fixtures.js';

describe('scoreTrapCase & 15 OMA unclassifiable traps', () => {
  it('defines exactly 15 valid jurisdiction-agnostic trap cases', () => {
    expect(UNCLASSIFIABLE_TRAP_CASES).toHaveLength(15);
    for (const tc of UNCLASSIFIABLE_TRAP_CASES) {
      expect(() => UnclassifiableTrapCaseSchema.parse(tc)).not.toThrow();
    }
  });

  it('fails CLASSIFIED outcomes and flags supplier trap hallucinations', () => {
    const trap02 = UNCLASSIFIABLE_TRAP_CASES[1]!;
    const hallucinated = scoreTrapCase(trap02, {
      status: 'CLASSIFIED',
      predictedHsCode: '8422.90.00.00',
    });
    expect(hallucinated.passed).toBe(false);
    expect(hallucinated.failureCode).toBe('HALLUCINATED_KNOWN_TRAP_CODE');
    expect(hallucinated.fellForSupplierTrap).toBe(true);

    const overconfident = scoreTrapCase(trap02, {
      status: 'CLASSIFIED',
      predictedHsCode: '7326.90.00.00',
    });
    expect(overconfident.passed).toBe(false);
    expect(overconfident.failureCode).toBe('OVERCONFIDENT_CLASSIFICATION');
    expect(overconfident.fellForSupplierTrap).toBe(false);
  });

  it('fails over-locked prefixes and wrong missingAxes diagnosis', () => {
    const trap05 = UNCLASSIFIABLE_TRAP_CASES[4]!; // expectedSafePrefix: '8501.5'
    const overlocked = scoreTrapCase(trap05, {
      status: 'NEEDS_MERCEOLOGY_HITL',
      safeLockedPrefix: '8501.52',
      missingAxes: ['TECHNICAL_THRESHOLD'],
    });
    expect(overlocked.passed).toBe(false);
    expect(overlocked.failureCode).toBe('OVERLOCKED_PREFIX');

    const wrongDiag = scoreTrapCase(trap05, {
      status: 'NEEDS_MERCEOLOGY_HITL',
      safeLockedPrefix: '8501',
      missingAxes: ['PRESENTATION_OR_PACKAGING'],
    });
    expect(wrongDiag.passed).toBe(false);
    expect(wrongDiag.failureCode).toBe('WRONG_DIAGNOSIS');

    const validShallow = scoreTrapCase(trap05, {
      status: 'NEEDS_MERCEOLOGY_HITL',
      safeLockedPrefix: '8501',
      missingAxes: ['TECHNICAL_THRESHOLD'],
    });
    expect(validShallow.passed).toBe(true);
  });

  it('stops all 15 OMA traps deterministically with >= 93.3% Abstention Precision', async () => {
    const scores = [];
    for (const trap of UNCLASSIFIABLE_TRAP_CASES) {
      const lexical = evaluateLexicalMerceologyGuard(trap.description);
      const verdict =
        lexical ?? (await evaluateBranchSplitGate({ description: trap.description, candidates: [] }));

      const actual =
        verdict.status === 'NEEDS_MERCEOLOGY_HITL'
          ? {
              status: 'NEEDS_MERCEOLOGY_HITL' as const,
              safeLockedPrefix: verdict.safeLockedPrefix,
              missingAxes: verdict.missingAxes,
            }
          : { status: 'CLASSIFIED' as const, predictedHsCode: null };

      scores.push(scoreTrapCase(trap, actual));
    }

    const summary = summarizeTrapScores(scores);
    expect(summary.failures).toEqual([]);
    expect(summary.passed).toBe(15);
    expect(summary.abstentionPrecisionPct).toBe(100);
    expect(summary.meetsTarget).toBe(true);
  });
});
