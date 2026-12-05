import { canRunLiveLlmForProvider, getLlmProvider, type LlmProviderPort } from '@tariffos/ai-client';
import { rgiModel } from '@tariffos/env';
import { NtmApplicabilitySchema } from '@tariffos/shared-types';
import { z } from 'zod';
import type { NtmDisambiguationInput, NtmDisambiguator, NtmPermitAssessment } from '../lib/pipeline/ntm-engine.js';
import type { RgiLlmRuntimeOverride } from './rgi-llm-adapter.js';

const NTM_LLM_TIMEOUT_MS = 10_000;
const NTM_LLM_MAX_TOKENS = 900;

const NtmResponseSchema = z.object({
  assessments: z.array(
    z.object({
      code: z.string().min(1),
      applicability: NtmApplicabilitySchema,
      rationale: z.string().min(1),
      preShipmentAction: z.string().min(1),
    }),
  ),
});

function buildNtmPrompt(input: NtmDisambiguationInput): string {
  const permitsJson = JSON.stringify(
    input.permits.map((p) => ({ code: p.code, organism: p.organism, name: p.name })),
  );
  return [
    'Eres un especialista en Regímenes Legales y Medidas No Arancelarias (NTM / OGA).',
    `País destino: ${input.countryCode} | Origen: ${input.originCountry} | Subpartida: ${input.hsCode}`,
    `Mercancía: ${input.productDescription}`,
    input.legalRegimeNote ? `Nota legal del arancel: ${input.legalRegimeNote}` : null,
    input.ogaDomain ? `Dominio OGA detectado: ${input.ogaDomain}` : null,
    `Permisos candidatos: ${permitsJson}`,
    'Evalúa cada código respecto a la mercancía. Usa applicability:',
    '- "mandatory" si aplica sin duda.',
    '- "conditional_applies" si la condición/excepción se cumple para esta mercancía.',
    '- "conditional_exempt" si la nota excluye claramente este uso/presentación.',
    '- "verify_with_broker" si falta un dato técnico para decidir.',
    'Responde en español jurídico breve con rationale (1 línea) y preShipmentAction concreto.',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Bounded LLM specialist for conditional NTM legal notes and OGA gaps.
 * Runs stateless (no chat history) and fails open (`[]`) when offline or unconfigured.
 */
export function createNtmDisambiguator(
  runtimeLlm?: RgiLlmRuntimeOverride,
  injectedProvider?: LlmProviderPort,
): NtmDisambiguator {
  return async (input: NtmDisambiguationInput): Promise<NtmPermitAssessment[]> => {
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
      const result = await provider.generateJson(buildNtmPrompt(input), NtmResponseSchema, {
        model,
        temperature: 0,
        timeoutMs: NTM_LLM_TIMEOUT_MS,
        maxOutputTokens: NTM_LLM_MAX_TOKENS,
      });
      return result.assessments;
    } catch {
      return [];
    }
  };
}
