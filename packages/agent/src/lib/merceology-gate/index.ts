export * from './merceology-gate.schema.js';
export {
  evaluateUnifiedMerceologyGate,
  toHitlClarifyingQuestion,
  type UnifiedMerceologyGateInput,
  type UnifiedMerceologyGateResult,
} from './unified-merceology-evaluator.js';
export { evaluateLexicalMerceologyGuard } from './lexical-merceology-guard.js';
export {
  buildBranchSplitGatePrompt,
  detectDeterministicBranchSplit,
  evaluateBranchSplitGate,
  type BranchSplitGateInput,
} from './branch-split-gate.js';
export { buildMerceologyHitlPayload } from './hitl-payload.js';
export { UNCLASSIFIABLE_TRAP_CASES } from './trap-fixtures.js';
export {
  ABSTENTION_PRECISION_TARGET_PCT,
  scoreTrapCase,
  summarizeTrapScores,
  type TrapSuiteSummary,
} from './score-trap-case.js';
