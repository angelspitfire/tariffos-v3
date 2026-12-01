import { getLlmProvider } from '@tariffos/ai-client';
import { rgiModel } from '@tariffos/env';
import { z } from 'zod';
import type { TariffQueryRewrite } from '../lib/pipeline/types.js';
import type { RgiLlmRuntimeOverride } from './rgi-llm-adapter.js';

const REWRITE_TIMEOUT_MS = 12_000;
const REWRITE_MAX_OUTPUT_TOKENS = 400;

const QueryRewriteSchema = z.object({
  saDescription: z.string().trim().min(2),
  candidateHeadings4: z
    .array(z.string().trim())
    .default([])
    .transform((arr) =>
      arr
        .map((h) => h.replace(/\D/g, '').slice(0, 4))
        .filter((h) => h.length === 4)
        .slice(0, 3),
    ),
  saTerms: z.array(z.string().trim().min(2)).default([]).transform((arr) => arr.slice(0, 8)),
});

function buildRewritePrompt(description: string, countryCode: string): string {
  return `You are a Harmonized System (WCO SA) merceological translator for ${countryCode} customs tariff search.
Translate the commercial product description (including brand names, model numbers, or English jargon) into official Spanish Harmonized System legal terminology and 1 to 3 probable 4-digit SA headings (RGI 1).
Respond ONLY with valid JSON matching:
{
  "saDescription": "concise Spanish SA description of what the good physically is and does",
  "candidateHeadings4": ["xxxx"],
  "saTerms": ["spanish", "sa", "keywords"]
}

Product: ${description}`;
}

export interface QueryRewriterOptions {
  rethrowOnError?: boolean;
}

export function createQueryRewriter(
  runtimeLlm?: RgiLlmRuntimeOverride,
  options?: QueryRewriterOptions,
) {
  return async function rewriteQueryForTariff(input: {
    description: string;
    countryCode: string;
  }): Promise<TariffQueryRewrite | null> {
    try {
      const provider = getLlmProvider(
        runtimeLlm ? { provider: runtimeLlm.provider, baseUrl: runtimeLlm.baseUrl } : undefined,
      );
      const modelId = runtimeLlm ? runtimeLlm.model : rgiModel(false);
      return await provider.generateJson(
        buildRewritePrompt(input.description, input.countryCode),
        QueryRewriteSchema,
        {
          model: modelId,
          temperature: 0,
          timeoutMs: REWRITE_TIMEOUT_MS,
          maxOutputTokens: REWRITE_MAX_OUTPUT_TOKENS,
        },
      );
    } catch (err: unknown) {
      if (options?.rethrowOnError) throw err;
      return null;
    }
  };
}
