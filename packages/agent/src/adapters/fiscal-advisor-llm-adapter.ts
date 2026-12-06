import { canRunLiveLlmForProvider, getLlmProvider, type LlmProviderPort } from '@tariffos/ai-client';
import { rgiModel } from '@tariffos/env';
import { z } from 'zod';
import type {
  FiscalAdvisorLlmInput,
  FiscalAdvisorPort,
  FiscalProposalEnrichment,
} from '../lib/pipeline/fiscal-advisor.js';
import type { RgiLlmRuntimeOverride } from './rgi-llm-adapter.js';

const FISCAL_LLM_TIMEOUT_MS = 10_000;
const FISCAL_LLM_MAX_TOKENS = 800;

const FiscalEnrichmentResponseSchema = z.object({
  enrichments: z.array(
    z.object({
      id: z.string().min(1),
      rationale: z.string().min(1).optional(),
      requiredDocument: z.string().min(1).optional(),
    }),
  ),
});

function buildFiscalPrompt(input: FiscalAdvisorLlmInput): string {
  const serialized = JSON.stringify(
    input.proposals.map((p) => ({
      id: p.id,
      kind: p.kind,
      referenceCode: p.referenceCode,
      requiredDocument: p.requiredDocument,
    })),
  );
  return [
    'Eres un asesor aduanero especialista en valoración, convenios preferenciales (ALADI/MERCOSUR/ACE) y exoneraciones.',
    `País destino: ${input.countryCode} | Origen: ${input.originCountry} | Subpartida fijada: ${input.hsCode}`,
    `Mercancía: ${input.productDescription}`,
    `Propuestas HITL candidatas: ${serialized}`,
    'Sin cambiar el código HS, precisa en español breve para cada id el requisito documental exacto (requiredDocument) y el sustento práctico (rationale).',
  ].join('\n');
}

/**
 * Bounded stateless LLM specialist for post-classification fiscal optimization proposals.
 * Fails open (`[]`) when offline or unconfigured so deterministic proposals remain unaffected.
 */
export function createFiscalAdvisor(
  runtimeLlm?: RgiLlmRuntimeOverride,
  injectedProvider?: LlmProviderPort,
): FiscalAdvisorPort {
  return async (input: FiscalAdvisorLlmInput): Promise<FiscalProposalEnrichment[]> => {
    if (!injectedProvider && runtimeLlm && !canRunLiveLlmForProvider(runtimeLlm.provider, runtimeLlm.baseUrl)) {
      return [];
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
      const res = await provider.generateJson(buildFiscalPrompt(input), FiscalEnrichmentResponseSchema, {
        model,
        temperature: 0,
        timeoutMs: FISCAL_LLM_TIMEOUT_MS,
        maxOutputTokens: FISCAL_LLM_MAX_TOKENS,
      });
      return res.enrichments;
    } catch {
      return [];
    }
  };
}
