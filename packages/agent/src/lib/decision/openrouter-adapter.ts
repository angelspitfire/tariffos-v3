import { OPENROUTER_BASE_URL, OpenAICompatibleAdapter } from '@tariffos/ai-client';
import { z } from 'zod';
import type {
  ComplianceChoiceAnswer,
  ComplianceChoicePrompt,
  DecisionProvider,
} from './provider.js';

const DEFAULT_JEV_OPENROUTER_MODEL = 'google/gemini-2.5-flash-lite';
const JEV_TIMEOUT_MS = 8_000;
const JEV_MAX_TOKENS = 160;

const ChoiceResponseSchema = z.object({
  choice: z.string(),
  confidence: z.number().min(0).max(1),
});

function resolveJevOpenRouterModel(): string {
  return (
    process.env.JEV_MODEL?.trim() ||
    process.env.SYSTEM_ONE_MODEL?.trim() ||
    DEFAULT_JEV_OPENROUTER_MODEL
  );
}

function buildChoicePrompt(input: ComplianceChoicePrompt): string {
  const categoryList = Object.entries(input.categories)
    .map(([key, desc]) => `- "${key}": ${desc}`)
    .join('\n');

  return [
    'You are System One (Jev), an ultra-fast customs classification router.',
    input.prompt,
    '',
    'Allowed category keys (choose EXACTLY one key):',
    categoryList,
    '',
    'State JSON:',
    JSON.stringify(input.state),
    '',
    'Respond ONLY with JSON: {"choice": "<exact_category_key>", "confidence": <0..1>}.',
  ].join('\n');
}

/** OpenRouter-backed Jev decision provider reusing `@tariffos/ai-client`. */
export function openrouterDecisionProvider(): DecisionProvider {
  const classifyChoice = async (
    input: ComplianceChoicePrompt,
  ): Promise<ComplianceChoiceAnswer> => {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'OPENROUTER_API_KEY is not set. Populate it in .env.local or Vercel — OpenRouter Jev refuses to run without a key.',
      );
    }

    const adapter = new OpenAICompatibleAdapter(undefined, {
      provider: 'openrouter',
      apiKey,
      baseUrl: process.env.OPENROUTER_BASE_URL?.trim() || OPENROUTER_BASE_URL,
    });

    const raw = await adapter.generateJson(buildChoicePrompt(input), ChoiceResponseSchema, {
      model: resolveJevOpenRouterModel(),
      temperature: 0,
      maxOutputTokens: JEV_MAX_TOKENS,
      timeoutMs: JEV_TIMEOUT_MS,
    });

    const validChoice = raw.choice.trim();
    if (validChoice in input.categories) {
      return { choice: validChoice, confidence: raw.confidence };
    }

    const fallbackChoice =
      'allowed' in input.categories ? 'allowed' : (Object.keys(input.categories)[0] ?? 'allowed');
    return { choice: fallbackChoice, confidence: 0 };
  };

  return {
    name: 'openrouter-jev',
    classifyChoice,
  };
}
