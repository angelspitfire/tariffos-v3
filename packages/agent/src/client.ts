export {
  DETERMINISTIC_ENGINE_VERSION,
  resolveDeterministicTariffBatch,
  type DeterministicTariffBatchInput,
  type DeterministicTariffBatchItemInput,
  type DeterministicTariffBatchItemResult,
  type DeterministicTariffBatchResult,
  type DeterministicTariffBatchTotals,
} from './lib/pipeline/deterministic-tariff-batch.js';
export {
  calculateDeterministicDuties,
  calculateFullDuties,
  calculateCustomsDuties,
  computeCustomsValuation,
  assertTemporalValidity,
  isTemporallyValid,
  TemporalValidityError,
  DutyCalculationResultSchema,
  type DutyEngineInput,
  type DutyEngineResult,
  type DutyCalculationResult,
  type TaxStepTrace,
  type CommercialItemValuationInput,
  type JurisdictionScheduleSnapshot,
  type ExchangeRateSnapshot,
} from './lib/pipeline/duties.js';
export { inferTradeParamsFromContext } from './lib/pipeline/trade-context.js';
export {
  ORIGIN_COUNTRIES,
  INCOTERM_RULES,
  resolvePreferentialTreatment,
  detectOriginCodeFromText,
  detectIncotermFromText,
  type OriginCountryOption,
  type IncotermRule,
  type PreferentialAgreementResult,
} from './lib/pipeline/trade-preferences.js';
export {
  evaluateTradeRemedies,
  type TradeRemedyFlag,
} from './lib/pipeline/trade-remedies.js';
export {
  LOW_CONFIDENCE_REVIEW_THRESHOLD,
  createAgentReviewTrigger,
  resolveInitialDossierReview,
  applyApprovalPolicyToEnvelope,
} from './lib/pipeline/dossier-approval-policy.js';
export {
  AUTO_APPROVE_CONFIDENCE_THRESHOLD,
  HIGH_CONFIDENCE_THRESHOLD,
  MEDIUM_CONFIDENCE_THRESHOLD,
  REVIEW_CONFIDENCE_THRESHOLD,
  SUPPORTED_LIVE_COUNTRIES,
  isSupportedLiveCountry,
  type SupportedLiveCountry,
} from './lib/pipeline/thresholds.js';
export {
  CANONICAL_MERCEOLOGICAL_ATTRIBUTES,
  computeMerceologicalConfidence,
  isMissingAttributeText,
} from './lib/pipeline/merceological-specs.js';
export { buildMerceologicalSheet } from './lib/pipeline/merceological-hitl.js';
export {
  buildDefaultMerceologicalSheet,
  mergeUserEditedSheet,
} from './lib/pipeline/merceological-edit.js';
export {
  deriveDeterministicThreadTriage,
  type ThreadTriageInput,
} from './lib/decision/thread-triage.js';
export {
  extractThreadTriageSignals,
  type ExtractedThreadTriageSignals,
} from './lib/decision/thread-triage-extract.js';
