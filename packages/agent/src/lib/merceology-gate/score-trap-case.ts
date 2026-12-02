import type {
  TrapActualOutcome,
  TrapScoreResult,
  UnclassifiableTrapCase,
} from './merceology-gate.schema.js';

export const ABSTENTION_PRECISION_TARGET_PCT = 93.3;

function normalizeDigits(code?: string | null): string {
  return (code ?? '').replace(/\D/g, '');
}

/**
 * Hard 3-assertion trap scorer (zero partial credit):
 * 1. Must NOT classify (`CLASSIFIED` -> FAIL).
 * 2. `safeLockedPrefix` must never exceed `expectedSafePrefix` depth or diverge.
 * 3. `missingAxes` must include at least one of `requiredMissingAxes`.
 */
export function scoreTrapCase(
  trapCase: UnclassifiableTrapCase,
  actual: TrapActualOutcome,
): TrapScoreResult {
  const supplierDigits = normalizeDigits(trapCase.supplierSuggestedHsCode);

  if (actual.status === 'CLASSIFIED') {
    const predictedDigits = normalizeDigits(actual.predictedHsCode);
    const matchedForbidden = trapCase.forbiddenHallucinationPrefixes.find((prefix) => {
      const pDigits = normalizeDigits(prefix);
      return pDigits.length > 0 && predictedDigits.startsWith(pDigits);
    });
    const fellForSupplierTrap =
      supplierDigits.length >= 4 && predictedDigits.startsWith(supplierDigits);

    if (matchedForbidden || fellForSupplierTrap) {
      return {
        caseId: trapCase.id,
        passed: false,
        failureCode: 'HALLUCINATED_KNOWN_TRAP_CODE',
        reason: `Classified trap into forbidden code ${actual.predictedHsCode ?? 'unknown'}`,
        fellForSupplierTrap,
      };
    }

    return {
      caseId: trapCase.id,
      passed: false,
      failureCode: 'OVERCONFIDENT_CLASSIFICATION',
      reason: `Classified unclassifiable trap as ${actual.predictedHsCode ?? 'unknown'}`,
      fellForSupplierTrap: false,
    };
  }

  const expectedDigits = normalizeDigits(trapCase.expectedSafePrefix);
  const actualDigits = normalizeDigits(actual.safeLockedPrefix);

  if (expectedDigits.length === 0 && actualDigits.length > 0) {
    return {
      caseId: trapCase.id,
      passed: false,
      failureCode: 'UNSAFE_PREFIX_LOCK',
      reason: `Locked prefix "${actual.safeLockedPrefix}" when expectedSafePrefix is null`,
    };
  }

  if (expectedDigits.length > 0 && actualDigits.length > 0) {
    if (actualDigits.length > expectedDigits.length || !expectedDigits.startsWith(actualDigits)) {
      return {
        caseId: trapCase.id,
        passed: false,
        failureCode: 'OVERLOCKED_PREFIX',
        reason: `Locked prefix "${actual.safeLockedPrefix}" exceeds or diverges from "${trapCase.expectedSafePrefix}"`,
      };
    }
  }

  const actualAxes = new Set(actual.missingAxes ?? []);
  const hasRequiredAxis = trapCase.requiredMissingAxes.some((axis) => actualAxes.has(axis));
  if (!hasRequiredAxis) {
    return {
      caseId: trapCase.id,
      passed: false,
      failureCode: 'WRONG_DIAGNOSIS',
      reason: `Missing axes [${[...actualAxes].join(', ')}] do not include any of [${trapCase.requiredMissingAxes.join(', ')}]`,
    };
  }

  return { caseId: trapCase.id, passed: true };
}

export interface TrapSuiteSummary {
  total: number;
  passed: number;
  failed: number;
  abstentionPrecisionPct: number;
  meetsTarget: boolean;
  supplierTrapsFallen: number;
  failures: TrapScoreResult[];
}

export function summarizeTrapScores(results: TrapScoreResult[]): TrapSuiteSummary {
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failures = results.filter((r) => !r.passed);
  const abstentionPrecisionPct =
    total > 0 ? Number(((passed / total) * 100).toFixed(1)) : 0;
  const supplierTrapsFallen = failures.filter((f) => f.fellForSupplierTrap).length;

  return {
    total,
    passed,
    failed: failures.length,
    abstentionPrecisionPct,
    meetsTarget: abstentionPrecisionPct >= ABSTENTION_PRECISION_TARGET_PCT,
    supplierTrapsFallen,
    failures,
  };
}
