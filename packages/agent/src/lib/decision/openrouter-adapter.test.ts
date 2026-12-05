import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  generateJson: vi.fn(),
  adapterCtor: vi.fn(),
}));

vi.mock('@tariffos/ai-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tariffos/ai-client')>();
  return {
    ...actual,
    OpenAICompatibleAdapter: vi.fn().mockImplementation(function MockAdapter(...args: unknown[]) {
      mocks.adapterCtor(...args);
      return { generateJson: mocks.generateJson };
    }),
  };
});

import { openrouterDecisionProvider } from './openrouter-adapter.js';
import { defaultProvider, hasConfiguredDecisionProvider } from './provider.js';

describe('openrouterDecisionProvider & decision provider routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('classifies choices through OpenRouter using OpenAICompatibleAdapter.generateJson', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'sk-or-test-123');
    vi.stubEnv('JEV_MODEL', 'google/gemini-2.5-flash-lite');
    mocks.generateJson.mockResolvedValueOnce({ choice: 'single_ruling', confidence: 0.93 });

    const provider = openrouterDecisionProvider();
    expect(provider.name).toBe('openrouter-jev');

    const result = await provider.classifyChoice({
      state: { message: 'Bomba centrífuga 5 HP', hasAttachments: false },
      prompt: 'Classify thread intent.',
      categories: {
        quick_lookup: 'General question',
        single_ruling: 'Formal classification ruling',
      },
    });

    expect(result).toEqual({ choice: 'single_ruling', confidence: 0.93 });
    expect(mocks.adapterCtor).toHaveBeenCalledWith(undefined, {
      provider: 'openrouter',
      apiKey: 'sk-or-test-123',
      baseUrl: 'https://openrouter.ai/api/v1',
    });
    expect(mocks.generateJson).toHaveBeenCalledWith(
      expect.stringContaining('single_ruling'),
      expect.anything(),
      expect.objectContaining({
        model: 'google/gemini-2.5-flash-lite',
        temperature: 0,
      }),
    );
  });

  it('throws when OPENROUTER_API_KEY is missing and normalizes unknown categories', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', '');
    await expect(
      openrouterDecisionProvider().classifyChoice({
        state: {},
        prompt: 'Classify',
        categories: { allowed: 'Allowed', prohibited_tariff: 'Blocked' },
      }),
    ).rejects.toThrow(/OPENROUTER_API_KEY/i);

    vi.stubEnv('OPENROUTER_API_KEY', 'sk-or-test-123');
    mocks.generateJson.mockResolvedValueOnce({ choice: 'unexpected_label', confidence: 0.4 });
    const fallback = await openrouterDecisionProvider().classifyChoice({
      state: {},
      prompt: 'Classify',
      categories: { allowed: 'Allowed', prohibited_tariff: 'Blocked' },
    });
    expect(fallback).toEqual({ choice: 'allowed', confidence: 0 });
  });

  it('selects openrouter-jev by default when OPENROUTER_API_KEY is set and respects DECISION_PROVIDER=typesafe', () => {
    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubEnv('TYPESAFE_API_KEY', '');
    vi.stubEnv('DECISION_PROVIDER', '');
    expect(hasConfiguredDecisionProvider()).toBe(false);

    vi.stubEnv('OPENROUTER_API_KEY', 'sk-or-test-123');
    expect(hasConfiguredDecisionProvider()).toBe(true);
    expect(defaultProvider().name).toBe('openrouter-jev');

    vi.stubEnv('DECISION_PROVIDER', 'typesafe');
    expect(hasConfiguredDecisionProvider()).toBe(false);

    vi.stubEnv('TYPESAFE_API_KEY', 'ts-key-123');
    expect(hasConfiguredDecisionProvider()).toBe(true);
    expect(defaultProvider().name).toBe('typesafe-jev');
  });

  it('classifies multiple questions in one generateJson call via classifyMultiChoice', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'sk-or-test-123');
    mocks.generateJson.mockResolvedValueOnce({
      answers: {
        compliance: { choice: 'allowed', confidence: 0.97 },
        groundingNeed: { choice: 'brand_or_model_lookup', confidence: 0.88 },
      },
    });

    const result = await openrouterDecisionProvider().classifyMultiChoice?.({
      state: { product: 'iPhone 16 Pro Max 256GB' },
      questions: {
        compliance: {
          prompt: 'Compliance check',
          categories: { allowed: 'Allowed', prohibited_tariff: 'Blocked' },
        },
        groundingNeed: {
          prompt: 'Grounding need',
          categories: { skip: 'Skip', brand_or_model_lookup: 'Lookup' },
        },
      },
    });

    expect(mocks.generateJson).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      compliance: { choice: 'allowed', confidence: 0.97 },
      groundingNeed: { choice: 'brand_or_model_lookup', confidence: 0.88 },
    });
  });
});
