import { canRunLiveLlmForProvider, getLlmProvider, type LlmProviderPort } from '@tariffos/ai-client';
import { rgiModel } from '@tariffos/env';
import { SufficiencyVerdictSchema } from '../lib/merceology-gate/merceology-gate.schema.js';
import type { RgiLlmRuntimeOverride } from './rgi-llm-adapter.js';

const MERCEOLOGY_GATE_TIMEOUT_MS = 12_000;
const MERCEOLOGY_GATE_MAX_TOKENS = 1_200;

/**
 * Structured LLM evaluator for `NationalTariff` sibling branch splits when
 * deterministic rules do not already resolve/block the description.
 * Fails open (`null`) when offline or unconfigured so Tier 0/deterministic rules remain unaffected.
 */
export function createMerceologyGateEvaluator(
  runtimeLlm?: RgiLlmRuntimeOverride,
  injectedProvider?: LlmProviderPort,
): (prompt: string) => Promise<unknown> {
  return async (prompt: string) => {
    if (!injectedProvider && runtimeLlm && !canRunLiveLlmForProvider(runtimeLlm.provider)) {
      return null;
    }
    try {
      const provider =
        injectedProvider ??
        getLlmProvider(
          runtimeLlm
            ? { provider: runtimeLlm.provider, baseUrl: runtimeLlm.baseUrl }
            : undefined,
        );
      const model = runtimeLlm?.model ?? rgiModel(false);
      return await provider.generateJson(prompt, SufficiencyVerdictSchema, {
        model,
        temperature: 0,
        timeoutMs: MERCEOLOGY_GATE_TIMEOUT_MS,
        maxOutputTokens: MERCEOLOGY_GATE_MAX_TOKENS,
      });
    } catch {
      return null;
    }
  };
}
