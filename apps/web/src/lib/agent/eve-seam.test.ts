import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentReviewTriggerSchema } from '@tariffos/shared-types';

const mockFindUnique = vi.hoisted(() => vi.fn());

vi.mock('@tariffos/database', () => ({
  prisma: {
    systemSetting: {
      findUnique: mockFindUnique,
    },
  },
}));

import {
  DEFAULT_ANTHROPIC_MODEL,
  parseEveModelSpec,
  readSystemLlmRuntimeOverride,
  resetSystemLlmOverrideCacheForTests,
  resolveEveModel,
  resolveEveModelFromOverride,
} from '../../../../../agent/model-resolver';
import requestDossierReviewTool, {
  executeRequestDossierReview,
  RequestDossierReviewInputSchema,
} from '../../../../../agent/tools/request_dossier_review';
import eveAgent, {
  PREVIEW_SESSION_TIMEOUT_MS,
  PRODUCTION_SESSION_TIMEOUT_MS,
  resolveEveReasoningEffort,
  resolveEveSessionTimeoutMs,
  shouldUseLocalEnvModel,
} from '../../../../../agent/agent';
import {
  ClassifyItemInputSchema,
  resolveToolTenantId,
} from '../../../../../agent/tools/classify_item';
import calculateDutiesTool from '../../../../../agent/tools/calculate_duties';

describe('Eve swap-ready model resolver', () => {
  const originalEveModel = process.env.EVE_MODEL;

  afterEach(() => {
    if (originalEveModel === undefined) {
      delete process.env.EVE_MODEL;
    } else {
      process.env.EVE_MODEL = originalEveModel;
    }
  });

  it('defaults to Anthropic claude-sonnet-4 when EVE_MODEL is unset', () => {
    delete process.env.EVE_MODEL;
    expect(parseEveModelSpec()).toEqual({
      provider: 'anthropic',
      modelId: DEFAULT_ANTHROPIC_MODEL,
    });
    const model = resolveEveModel();
    expect(model).toMatchObject({
      modelId: DEFAULT_ANTHROPIC_MODEL,
      provider: expect.stringMatching(/anthropic/i),
    });
  });

  it('resolves provider-prefixed OpenAI and Anthropic specs from EVE_MODEL', () => {
    process.env.EVE_MODEL = 'openai:gpt-4.1';
    expect(parseEveModelSpec()).toEqual({
      provider: 'openai',
      modelId: 'gpt-4.1',
    });
    const openaiModel = resolveEveModel();
    expect(openaiModel).toMatchObject({
      modelId: 'gpt-4.1',
      provider: expect.stringMatching(/openai/i),
    });

    process.env.EVE_MODEL = 'anthropic:claude-opus-4';
    const anthropicModel = resolveEveModel();
    expect(anthropicModel).toMatchObject({
      modelId: 'claude-opus-4',
      provider: expect.stringMatching(/anthropic/i),
    });
  });

  it('treats bare model names as Anthropic and slash-qualified IDs as Vercel AI Gateway strings', () => {
    expect(parseEveModelSpec('claude-sonnet-4-5')).toEqual({
      provider: 'anthropic',
      modelId: 'claude-sonnet-4-5',
    });

    const gatewayModel = resolveEveModel('anthropic/claude-sonnet-4');
    expect(gatewayModel).toBe('anthropic/claude-sonnet-4');
  });

  it('resolves OpenRouter and NVIDIA Build specs from EVE_MODEL', () => {
    expect(parseEveModelSpec('openrouter:')).toEqual({
      provider: 'openrouter',
      modelId: 'nvidia/nemotron-3.5-super-vl',
    });
    expect(parseEveModelSpec('nvidia:')).toEqual({
      provider: 'nvidia',
      modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    });

    process.env.EVE_MODEL = 'openrouter:nvidia/nemotron-3.5-super-vl';
    expect(parseEveModelSpec()).toEqual({
      provider: 'openrouter',
      modelId: 'nvidia/nemotron-3.5-super-vl',
    });
    const openrouterModel = resolveEveModel();
    expect(openrouterModel).toMatchObject({
      modelId: 'nvidia/nemotron-3.5-super-vl',
      provider: expect.stringMatching(/openrouter/i),
    });

    process.env.EVE_MODEL = 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b';
    expect(parseEveModelSpec()).toEqual({
      provider: 'nvidia',
      modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    });
    const nvidiaModel = resolveEveModel();
    expect(nvidiaModel).toMatchObject({
      modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
      provider: expect.stringMatching(/nvidia/i),
    });
  });

  it('throws a clear error on unsupported provider prefixes', () => {
    expect(() => parseEveModelSpec('unsupported:foo-1')).toThrow(/Unsupported EVE_MODEL provider/);
  });

  it('resolves google and openai-compatible specs', () => {
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'AIza-test');
    vi.stubEnv('LLM_BASE_URL', 'http://127.0.0.1:11434/v1');

    const googleModel = resolveEveModel('google:gemini-2.5-flash');
    expect(googleModel).toMatchObject({
      modelId: 'gemini-2.5-flash',
      provider: expect.stringMatching(/google/i),
    });

    const compatModel = resolveEveModel('openai-compatible:qwen3:8b');
    expect(compatModel).toMatchObject({
      modelId: 'qwen3:8b',
      provider: expect.stringMatching(/openai-compatible/i),
    });
    vi.unstubAllEnvs();
  });
});

describe('Eve SystemSetting ai.runtime_config override', () => {
  afterEach(() => {
    resetSystemLlmOverrideCacheForTests();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('returns null without querying DB when DATABASE_URL is unset', async () => {
    vi.stubEnv('DATABASE_URL', '');
    expect(await readSystemLlmRuntimeOverride()).toBeNull();
    expect(mockFindUnique).not.toHaveBeenCalled();
  });

  it('reads and validates ai.runtime_config from SystemSetting when present and caches within TTL', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    mockFindUnique.mockResolvedValue({
      key: 'ai.runtime_config',
      value: JSON.stringify({
        provider: 'google',
        model: 'gemini-2.5-flash',
        deepModel: 'gemini-2.5-pro',
      }),
    });

    const override = await readSystemLlmRuntimeOverride();
    const cached = await readSystemLlmRuntimeOverride();
    expect(override).toEqual({
      provider: 'google',
      model: 'gemini-2.5-flash',
      baseUrl: null,
    });
    expect(cached).toEqual(override);
    expect(mockFindUnique).toHaveBeenCalledTimes(1);
  });

  it('applies DB override when provider credentials exist and falls back to EVE_MODEL otherwise', () => {
    vi.stubEnv('EVE_MODEL', 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b');
    vi.stubEnv('NVIDIA_API_KEY', 'nvapi-test');
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'AIza-test');
    vi.stubEnv('OPENROUTER_API_KEY', '');

    const overridden = resolveEveModelFromOverride({
      provider: 'google',
      model: 'gemini-2.5-flash',
      baseUrl: null,
    });
    expect(overridden).toMatchObject({
      modelId: 'gemini-2.5-flash',
      provider: expect.stringMatching(/google/i),
    });

    const fallback = resolveEveModelFromOverride({
      provider: 'openrouter',
      model: 'openai/gpt-4o-mini',
      baseUrl: null,
    });
    expect(fallback).toMatchObject({
      modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
      provider: expect.stringMatching(/nvidia/i),
    });
  });

  it('honors LLM_API_KEY in resolveEveModelFromOverride matching @tariffos/ai-client credentials', () => {
    vi.stubEnv('EVE_MODEL', 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b');
    vi.stubEnv('LLM_PROVIDER', 'google');
    vi.stubEnv('LLM_API_KEY', 'generic-google-key');
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', '');
    vi.stubEnv('NVIDIA_API_KEY', 'nvapi-fallback');

    const resolved = resolveEveModelFromOverride({
      provider: 'google',
      model: 'gemini-2.5-flash',
      baseUrl: null,
    });
    expect(resolved).toMatchObject({
      modelId: 'gemini-2.5-flash',
      provider: expect.stringMatching(/google/i),
    });
  });
});

describe('Eve request_dossier_review tool', () => {
  it('returns a schema-valid AgentReviewTrigger with reviewStatus in_review', async () => {
    expect(requestDossierReviewTool.description).toContain('in_review');

    const parsedInput = RequestDossierReviewInputSchema.parse({
      hsCode: '8501.52.10.00',
      invokedBySkill: 'venezuela-tariff-classification',
      reason: 'Falta potencia nominal y certificado SENCAMER para confirmar subpartida.',
      missingFields: ['potencia_nominal_kw', 'numero_fases'],
    });

    const result = await executeRequestDossierReview(parsedInput);
    expect(result.reviewStatus).toBe('in_review');
    expect(result.hsCode).toBe('8501.52.10.00');

    const validatedTrigger = AgentReviewTriggerSchema.parse(result);
    expect(validatedTrigger.invokedBySkill).toBe('venezuela-tariff-classification');
    expect(validatedTrigger.missingFields).toEqual(['potencia_nominal_kw', 'numero_fases']);
  });
});

describe('Eve hardened root agent and duty tool', () => {
  const mockMembershipFindFirst = vi.fn();

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('disables built-in defaultTools and excludes tenantId from classify_item schema', () => {
    expect((eveAgent as unknown as { defaultTools?: boolean }).defaultTools).toBe(false);
    expect('tenantId' in ClassifyItemInputSchema.shape).toBe(false);
  });

  it('defaults Eve reasoning effort to low for fast turns and honors valid EVE_REASONING overrides', () => {
    expect(resolveEveReasoningEffort(undefined)).toBe('low');
    expect(resolveEveReasoningEffort('')).toBe('low');
    expect(resolveEveReasoningEffort('invalid-level')).toBe('low');
    expect(resolveEveReasoningEffort('none')).toBe('none');
    expect(resolveEveReasoningEffort('medium')).toBe('medium');
    expect(resolveEveReasoningEffort('HIGH')).toBe('high');
  });

  it('resolves environment-differentiated idle session timeouts and wires limits.sessionTimeoutMs', () => {
    expect(PREVIEW_SESSION_TIMEOUT_MS).toBe(2 * 60 * 60 * 1_000);
    expect(PRODUCTION_SESSION_TIMEOUT_MS).toBe(7 * 24 * 60 * 60 * 1_000);

    expect(
      resolveEveSessionTimeoutMs({ NODE_ENV: 'production', VERCEL_ENV: 'production' }),
    ).toBe(PRODUCTION_SESSION_TIMEOUT_MS);
    expect(
      resolveEveSessionTimeoutMs({ NODE_ENV: 'production', VERCEL_ENV: 'preview' }),
    ).toBe(PREVIEW_SESSION_TIMEOUT_MS);
    expect(
      resolveEveSessionTimeoutMs({ NODE_ENV: 'development' }),
    ).toBe(PREVIEW_SESSION_TIMEOUT_MS);
    expect(
      resolveEveSessionTimeoutMs({ NODE_ENV: 'development', VERCEL_ENV: 'development' }),
    ).toBe(PREVIEW_SESSION_TIMEOUT_MS);
    expect(
      resolveEveSessionTimeoutMs({ NODE_ENV: 'production' }),
    ).toBe(PRODUCTION_SESSION_TIMEOUT_MS);

    expect(
      resolveEveSessionTimeoutMs({
        NODE_ENV: 'production',
        VERCEL_ENV: 'preview',
        EVE_SESSION_TIMEOUT_MS: '3600000',
      }),
    ).toBe(3_600_000);
    expect(
      resolveEveSessionTimeoutMs({
        NODE_ENV: 'production',
        VERCEL_ENV: 'production',
        EVE_SESSION_TIMEOUT_MS: 'false',
      }),
    ).toBe(false);
    expect(
      resolveEveSessionTimeoutMs({
        NODE_ENV: 'production',
        VERCEL_ENV: 'production',
        EVE_SESSION_TIMEOUT_MS: 'OFF',
      }),
    ).toBe(false);

    expect(
      resolveEveSessionTimeoutMs({
        NODE_ENV: 'production',
        VERCEL_ENV: 'preview',
        EVE_SESSION_TIMEOUT_MS: 'abc',
      }),
    ).toBe(PREVIEW_SESSION_TIMEOUT_MS);
    expect(
      resolveEveSessionTimeoutMs({
        NODE_ENV: 'production',
        VERCEL_ENV: 'preview',
        EVE_SESSION_TIMEOUT_MS: '-100',
      }),
    ).toBe(PREVIEW_SESSION_TIMEOUT_MS);
    expect(
      resolveEveSessionTimeoutMs({
        NODE_ENV: 'production',
        VERCEL_ENV: 'preview',
        EVE_SESSION_TIMEOUT_MS: '5000',
      }),
    ).toBe(PREVIEW_SESSION_TIMEOUT_MS);

    expect(
      (eveAgent as unknown as { limits?: { sessionTimeoutMs?: number | false } }).limits
        ?.sessionTimeoutMs,
    ).toBe(resolveEveSessionTimeoutMs());
  });

  it('prefers local .env EVE_MODEL over DB override in local development only', () => {
    expect(
      shouldUseLocalEnvModel({
        NODE_ENV: 'development',
        EVE_MODEL: 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b',
      }),
    ).toBe(true);
    expect(
      shouldUseLocalEnvModel({
        NODE_ENV: 'development',
        VERCEL: '1',
        VERCEL_ENV: 'development',
        EVE_MODEL: 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b',
      }),
    ).toBe(true);
    expect(
      shouldUseLocalEnvModel({
        NODE_ENV: 'development',
        VERCEL: '1',
        EVE_MODEL: 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b',
      }),
    ).toBe(true);
    expect(
      shouldUseLocalEnvModel({
        NODE_ENV: 'development',
        VERCEL: '1',
        VERCEL_ENV: 'preview',
        EVE_MODEL: 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b',
      }),
    ).toBe(false);
    expect(
      shouldUseLocalEnvModel({
        NODE_ENV: 'production',
        VERCEL: '1',
        VERCEL_ENV: 'production',
        EVE_MODEL: 'nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b',
      }),
    ).toBe(false);
    expect(shouldUseLocalEnvModel({ NODE_ENV: 'development', EVE_MODEL: '   ' })).toBe(false);
  });

  it('resolves tenantId server-side from session auth and calculates deterministic duties in calculate_duties tool', async () => {
    await expect(
      resolveToolTenantId({
        current: { principalId: 'local', authenticator: 'local-dev' },
      }),
    ).resolves.toBe('eve-local-dev');

    vi.stubEnv('NODE_ENV', 'production');
    await expect(resolveToolTenantId({ current: null })).rejects.toThrow(/Unauthorized/);

    expect(mockMembershipFindFirst).not.toHaveBeenCalled();
    const dutyOut = await (
      calculateDutiesTool as unknown as { execute: (input: Record<string, unknown>) => Promise<Record<string, unknown>> }
    ).execute({
      jurisdictionId: 've-seniat',
      hsCode: '8471.30.90.90',
      originCode: 'CN',
      incoterm: 'FOB',
      invoiceAmount: 1000,
      originChargesAmount: 0,
      freightAmount: 100,
      insuranceAmount: 50,
      baseAdValoremPercent: 16,
      vatPercent: 16,
      customsFeePercent: 1,
      exchangeRate: 40,
      applyExemption: false,
      hasCertificateOfOrigin: false,
      applyAntidumping: false,
      antidumpingPercent: 0,
    });
    expect(dutyOut.customsValue).toBe(1150);
  });
});
