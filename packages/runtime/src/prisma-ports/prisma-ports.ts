import {
  createFiscalAdvisor,
  createMerceologyGateEvaluator,
  createNtmDisambiguator,
  createQueryRewriter,
  createRgiLlmRunner,
  createWebSpecsFetcher,
  defaultProvider,
  fetchWebSpecsFromEnv,
  hasConfiguredDecisionProvider,
  runRgiWithLlm,
  type DecisionProviderMode,
  type PipelinePorts,
  type RgiLlmRuntimeOverride,
  type WebSearchProviderOverride,
} from '@tariffos/agent';
import {
  createPrismaTariffReadPortsWithAdapters,
  DEFAULT_TARIFF_READ_ADAPTERS,
  type PrismaTariffReadAdapters,
} from './prisma-tariff-read-ports.js';

export interface PrismaPipelinePortOptions {
  decisionProviderOverride?: DecisionProviderMode;
  webSearchProviderOverride?: WebSearchProviderOverride;
  rethrowRewriteErrors?: boolean;
}

export type PrismaPipelinePortAdapters = PrismaTariffReadAdapters;

/** Builds `@tariffos/agent` PipelinePorts over Prisma read ports + LLM/web adapters. */
export function createPrismaPipelinePortsWithAdapters(
  adapters: PrismaPipelinePortAdapters,
  runtimeLlm?: RgiLlmRuntimeOverride,
  options?: PrismaPipelinePortOptions,
): PipelinePorts {
  const decisionMode = options?.decisionProviderOverride;
  const webSearchMode = options?.webSearchProviderOverride;
  const fetchWebSpecs =
    webSearchMode === 'off'
      ? undefined
      : webSearchMode && webSearchMode !== 'auto'
        ? createWebSpecsFetcher(fetch, undefined, webSearchMode)
        : fetchWebSpecsFromEnv;

  return {
    ...createPrismaTariffReadPortsWithAdapters(adapters),
    decisionProvider: hasConfiguredDecisionProvider(decisionMode) ? defaultProvider(decisionMode) : undefined,
    fetchWebSpecs,
    rewriteQueryForTariff: createQueryRewriter(runtimeLlm, { rethrowOnError: options?.rethrowRewriteErrors }),
    runRgiReasoning: runtimeLlm ? createRgiLlmRunner(runtimeLlm) : runRgiWithLlm,
    evaluateMerceologyGate: createMerceologyGateEvaluator(runtimeLlm),
    evaluateNtmPermits: createNtmDisambiguator(runtimeLlm),
    adviseFiscal: createFiscalAdvisor(runtimeLlm),
  };
}

/** Hexagonal adapter wiring `@tariffos/agent` PipelinePorts to Prisma/Postgres and `@tariffos/ai-client`. */
export function createPrismaPipelinePorts(
  runtimeLlm?: RgiLlmRuntimeOverride,
  options?: PrismaPipelinePortOptions,
): PipelinePorts {
  return createPrismaPipelinePortsWithAdapters(DEFAULT_TARIFF_READ_ADAPTERS, runtimeLlm, options);
}
