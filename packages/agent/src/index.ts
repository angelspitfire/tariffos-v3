export {
  classifyInvoiceBatch,
  type GroundingBudget,
} from './lib/pipeline/orchestrator.js';
export * from './application/index.js';
export { createQueryRewriter } from './adapters/query-rewriter-adapter.js';
export { createNtmDisambiguator } from './adapters/ntm-llm-adapter.js';
export { createFiscalAdvisor } from './adapters/fiscal-advisor-llm-adapter.js';
export {
  evaluateFiscalProposals,
  type EvaluateFiscalProposalsInput,
  type FiscalAdvisorLlmInput,
  type FiscalAdvisorPort,
  type FiscalProposalEnrichment,
} from './lib/pipeline/fiscal-advisor.js';
export {
  evaluateNtmRequirements,
  hasConditionalNtmLanguage,
  type EvaluateNtmInput,
  type NtmDisambiguationInput,
  type NtmDisambiguator,
  type NtmPermitAssessment,
} from './lib/pipeline/ntm-engine.js';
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
  EngineDecimal,
  inferTradeParamsFromContext,
  type DutyEngineInput,
  type DutyEngineResult,
} from './lib/pipeline/duties.js';
export * from './domain/ports/index.js';
export {
  createAiStructuredExtractionAdapter,
  InMemoryStructuredExtractionAdapter,
  type AiStructuredExtractionOptions,
} from './adapters/ai-structured-extraction.js';
export * from './lib/document-ingestion/index.js';
export * from './lib/merceology-gate/index.js';
export * from './lib/pipeline/duty-v2-types.js';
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
  auditTariffAgainstOfficialSchedule,
  type TariffAuditInput,
  type TariffAuditResult,
  type TariffAuditDiscrepancy,
} from './lib/pipeline/tariff-validator.js';
export {
  RRF_K,
  DEFAULT_HYBRID_LIMIT,
  expandSiblingsForRgi,
  fuseHybridTariffCandidates,
  filterLegalNotesByChapter,
  retrieveHybridCandidates,
  type HybridFusionOptions,
} from './lib/pipeline/hybrid-retrieval.js';
export {
  isResidualSubheadingLeaf,
  selectSubheadingLeavesWithResiduals,
} from './lib/pipeline/sibling-expansion.js';
export {
  LOW_CONFIDENCE_REVIEW_THRESHOLD,
  createAgentReviewTrigger,
  resolveInitialDossierReview,
  applyApprovalPolicyToEnvelope,
} from './lib/pipeline/dossier-approval-policy.js';
export {
  CANONICAL_MERCEOLOGICAL_ATTRIBUTES,
  HITL_CONFIDENCE_THRESHOLD,
  computeMerceologicalConfidence,
  buildMerceologicalSheet,
  evaluateHitlGate,
  type BuildMerceologicalSheetInput,
  type HitlGateInput,
  type HitlGateResult,
} from './lib/pipeline/merceological-hitl.js';
export {
  mapPayloadToA2UIEnvelope,
  type MapPayloadToA2UIOptions,
} from './lib/pipeline/a2ui-mapper.js';
export {
  mapBatchToA2UIManifest,
  mapBatchToA2UIEnvelope,
  type MapBatchToA2UIOptions,
} from './lib/pipeline/a2ui-batch-mapper.js';
export {
  deduplicateInvoiceItems,
  buildItemKey,
  type DeduplicatedGroup,
} from './lib/pipeline/dedup.js';
export {
  runCompliancePreGate,
  type PreGateResult,
} from './lib/pipeline/pre-gate.js';
export {
  DEFAULT_MAX_WEB_GROUNDING_STANDARD,
  SHORT_DESCRIPTION_WORD_THRESHOLD,
  HIGH_CONFIDENCE_THRESHOLD,
  MEDIUM_CONFIDENCE_THRESHOLD,
  type InvoiceItemInput,
  type TariffCandidateRecord,
  type TariffQueryRewrite,
  type LegalNoteRecord,
  type SkuPrecedentRecord,
  type RgiModelOutput,
  type PipelinePorts,
  type PipelineRunOptions,
  type BatchPipelineResult,
} from './lib/pipeline/types.js';
export {
  defaultProvider,
  hasConfiguredDecisionProvider,
  runMultiChoice,
  type ComplianceChoiceAnswer,
  type ComplianceChoicePrompt,
  type DecisionProvider,
  type DecisionProviderMode,
  type MultiChoiceAnswers,
  type MultiChoicePrompt,
  type MultiChoiceQuestion,
} from './lib/decision/provider.js';
export {
  runItemPreTriage,
  type GroundingNeedChoice,
  type ItemPreTriageResult,
  type RgiComplexityChoice,
} from './lib/pipeline/pre-gate.js';
export { openrouterDecisionProvider } from './lib/decision/openrouter-adapter.js';
export { typesafeProvider } from './lib/decision/typesafe-adapter.js';
export {
  classifyThreadIntent,
  deriveDeterministicThreadTriage,
  type ThreadTriageInput,
} from './lib/decision/thread-triage.js';
export {
  extractThreadTriageSignals,
  type ExtractedThreadTriageSignals,
} from './lib/decision/thread-triage-extract.js';
export {
  AUTO_APPROVE_CONFIDENCE_THRESHOLD,
  REVIEW_CONFIDENCE_THRESHOLD,
  SUPPORTED_LIVE_COUNTRIES,
  isSupportedLiveCountry,
  type SupportedLiveCountry,
} from './lib/pipeline/thresholds.js';
export {
  canRunLiveLlm,
  canRunLiveLlmForProvider,
  getLlmProvider,
  listConfiguredLlmProviders,
  resolveApiKeyForProvider,
  resolveBaseUrlForProvider,
  resolveEmbeddingDims,
  resolveEmbeddingModel,
  resolveMaxRpm,
  resolveProvider,
  type LlmProvider,
  type LlmProviderAvailability,
} from '@tariffos/ai-client';
export { rgiModel, type WebSearchProviderOverride } from '@tariffos/env';
export {
  createRgiLlmRunner,
  runRgiWithLlm,
  type RgiLlmRuntimeOverride,
} from './adapters/rgi-llm-adapter.js';
export { createMerceologyGateEvaluator } from './adapters/merceology-gate-llm-adapter.js';
export { chapterToSectionPath } from './lib/pipeline/hs-sections.js';
export {
  searchParallelFast,
  type ParallelSearchItem,
  type ParallelSearchResponse,
} from './adapters/parallel-web-search.js';
export {
  createWebSearchClient,
  createWebSpecsFetcher,
  fetchWebSpecsFromEnv,
  searchWebSpecs,
  type WebSearchResponse,
  type WebSearchResultItem,
} from './adapters/web-search-adapter.js';
export {
  matchPrefixDigits,
  summarizeEvalResults,
  type EvalCaseResult,
  type EvalSummary,
  type GoldenCase,
} from './lib/pipeline/eval-metrics.js';
export {
  classifyEvalFailure,
  type EvalFailureClassification,
  type EvalFailureInput,
  type EvalFailureStage,
} from './lib/pipeline/eval-failure.js';
export {
  extractPdfPagesFromBuffer,
  type PdfPagesExtractionResult,
} from './lib/util/pdf-text.js';
