import { OPENROUTER_BASE_URL, OpenAICompatibleAdapter } from '@tariffos/ai-client';
import { z } from 'zod';
import type {
  ComplianceChoiceAnswer,
  ComplianceChoicePrompt,
  DecisionProvider,
  MultiChoiceAnswers,
  MultiChoicePrompt,
} from './provider.js';

const DEFAULT_JEV_OPENROUTER_MODEL = 'google/gemini-2.5-flash-lite';
const JEV_TIMEOUT_MS = 8_000;
const JEV_MAX_TOKENS = 160;
const JEV_MULTI_MAX_TOKENS = 320;

const ChoiceResponseSchema = z.object({
  choice: z.string(),
  confidence: z.number().min(0).max(1),
});

const MultiChoiceResponseSchema = z.object({
  answers: z.record(z.string(), ChoiceResponseSchema),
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

function buildMultiChoicePrompt(input: MultiChoicePrompt): string {
  const questionBlocks = Object.entries(input.questions)
    .map(([key, q]) => {
      const cats = Object.entries(q.categories)
        .map(([catKey, desc]) => `  - "${catKey}": ${desc}`)
        .join('\n');
      return `Question "${key}": ${q.prompt}\nAllowed keys:\n${cats}`;
    })
    .join('\n\n');

  return [
    'You are System One (Jev), an ultra-fast customs classification router.',
    'Answer ALL questions below using ONLY exact category keys.',
    '',
    questionBlocks,
    '',
    'State JSON:',
    JSON.stringify(input.state),
    '',
    'Respond ONLY with JSON: {"answers": {"<question_key>": {"choice": "<exact_category_key>", "confidence": <0..1>}}}.',
  ].join('\n');
}

function resolveValidChoice(
  raw: ComplianceChoiceAnswer | undefined,
  categories: Record<string, string>,
): ComplianceChoiceAnswer {
  const validChoice = raw?.choice.trim() ?? '';
  if (validChoice in categories) {
    return { choice: validChoice, confidence: raw?.confidence ?? 0 };
  }
  const fallbackChoice =
    'allowed' in categories ? 'allowed' : (Object.keys(categories)[0] ?? 'allowed');
  return { choice: fallbackChoice, confidence: 0 };
}

function createOpenRouterAdapter(): OpenAICompatibleAdapter {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'OPENROUTER_API_KEY is not set. Populate it in .env.local or Vercel — OpenRouter Jev refuses to run without a key.',
    );
  }
  return new OpenAICompatibleAdapter(undefined, {
    provider: 'openrouter',
    apiKey,
    baseUrl: process.env.OPENROUTER_BASE_URL?.trim() || OPENROUTER_BASE_URL,
  });
}

/** OpenRouter-backed Jev decision provider reusing `@tariffos/ai-client`. */
export function openrouterDecisionProvider(): DecisionProvider {
  const classifyChoice = async (
    input: ComplianceChoicePrompt,
  ): Promise<ComplianceChoiceAnswer> => {
    const adapter = createOpenRouterAdapter();
    const raw = await adapter.generateJson(buildChoicePrompt(input), ChoiceResponseSchema, {
      model: resolveJevOpenRouterModel(),
      temperature: 0,
      maxOutputTokens: JEV_MAX_TOKENS,
      timeoutMs: JEV_TIMEOUT_MS,
    });
    return resolveValidChoice(raw, input.categories);
  };

  const classifyMultiChoice = async (
    input: MultiChoicePrompt,
  ): Promise<MultiChoiceAnswers> => {
    const adapter = createOpenRouterAdapter();
    const raw = await adapter.generateJson(
      buildMultiChoicePrompt(input),
      MultiChoiceResponseSchema,
      {
        model: resolveJevOpenRouterModel(),
        temperature: 0,
        maxOutputTokens: JEV_MULTI_MAX_TOKENS,
        timeoutMs: JEV_TIMEOUT_MS,
      },
    );
    const out: MultiChoiceAnswers = {};
    for (const [key, q] of Object.entries(input.questions)) {
      out[key] = resolveValidChoice(raw.answers[key], q.categories);
    }
    return out;
  };

  return {
    name: 'openrouter-jev',
    classifyChoice,
    classifyMultiChoice,
  };
}
