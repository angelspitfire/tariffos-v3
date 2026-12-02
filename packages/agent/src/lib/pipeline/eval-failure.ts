import { matchPrefixDigits } from './eval-metrics.js';

export type EvalFailureStage =
  | 'retrieval_miss'
  | 'rgi_4d_miss'
  | 'rgi_6d_miss'
  | 'rgi_10d_miss';

export interface EvalFailureInput {
  expectedHs10: string;
  acceptableHs10?: string[];
  predictedHs: string | null;
  retrievedHsCodes: string[];
  retrievalOnly: boolean;
}

export interface EvalFailureClassification {
  isMiss: boolean;
  stage?: EvalFailureStage;
  inPool: boolean;
}

const RETRIEVAL_TOP_K = 10;

/**
 * Classifies an evaluation outcome into retrieval vs RGI 4/6/10-digit failure stage
 * and records whether a valid target HS code entered the candidate pool.
 */
export function classifyEvalFailure(input: EvalFailureInput): EvalFailureClassification {
  const targets = [input.expectedHs10, ...(input.acceptableHs10 ?? [])];

  if (input.retrievalOnly) {
    const inTopK = input.retrievedHsCodes
      .slice(0, RETRIEVAL_TOP_K)
      .some((code) => targets.some((target) => matchPrefixDigits(code, target, 6)));
    return inTopK
      ? { isMiss: false, inPool: true }
      : { isMiss: true, stage: 'retrieval_miss', inPool: false };
  }

  const inPool6 = input.retrievedHsCodes.some((code) =>
    targets.some((target) => matchPrefixDigits(code, target, 6)),
  );
  const inPool10 = input.retrievedHsCodes.some((code) =>
    targets.some((target) => matchPrefixDigits(code, target, 10)),
  );

  const hit10 = targets.some((target) => matchPrefixDigits(input.predictedHs, target, 10));
  if (hit10) {
    return { isMiss: false, inPool: inPool10 };
  }

  if (!inPool6) {
    return { isMiss: true, stage: 'retrieval_miss', inPool: false };
  }
  if (!targets.some((target) => matchPrefixDigits(input.predictedHs, target, 4))) {
    return { isMiss: true, stage: 'rgi_4d_miss', inPool: inPool10 };
  }
  if (!targets.some((target) => matchPrefixDigits(input.predictedHs, target, 6))) {
    return { isMiss: true, stage: 'rgi_6d_miss', inPool: inPool10 };
  }

  return { isMiss: true, stage: 'rgi_10d_miss', inPool: inPool10 };
}
