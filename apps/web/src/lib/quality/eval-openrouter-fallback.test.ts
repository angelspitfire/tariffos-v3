import { describe, expect, it, vi } from 'vitest';
import type { PipelinePorts, RgiModelOutput } from '@tariffos/agent';
import { createQueryRewriter } from '../../../../../packages/agent/src/adapters/query-rewriter-adapter';
import {
  configureEvalPipelinePorts,
  createEvalFallbackPorts,
  resolveOpenRouterFreeModel,
} from '../../../../../scripts/eval/openrouter-fallback';

function stubPorts(overrides: Partial<PipelinePorts>): PipelinePorts {
  return {
    findSkuPrecedent: vi.fn(async () => null),
    searchTariffCandidates: vi.fn(async () => []),
    getLegalNotes: vi.fn(async () => []),
    verifyHsCode: vi.fn(async () => null),
    runRgiReasoning: vi.fn(),
    ...overrides,
  };
}

describe('eval openrouter fallback', () => {
  it('maps Nvidia Nemotron slugs to exact OpenRouter :free equivalents', () => {
    expect(resolveOpenRouterFreeModel('nvidia/nemotron-3.5-super-vl-120b-a12b')).toBe(
      'nvidia/nemotron-3.5-super-vl:free',
    );
    expect(resolveOpenRouterFreeModel('nvidia/nemotron-3-ultra-550b-a55b')).toBe(
      'nvidia/nemotron-3-ultra-550b-a55b:free',
    );
    expect(resolveOpenRouterFreeModel('nvidia/nemotron-3.5-lightning')).toBe(
      'nvidia/nemotron-3.5-lightning:free',
    );
    expect(resolveOpenRouterFreeModel('nvidia/nemotron-3.5-super-vl:free')).toBe(
      'nvidia/nemotron-3.5-super-vl:free',
    );
    expect(resolveOpenRouterFreeModel('nvidia/custom-model')).toBe('nvidia/custom-model:free');
  });

  it('uses primary when healthy, falls back on 429/AI_APICallError, and disables after quota 402/429', async () => {
    const primaryOut = { hsCode: '8471.30.19.90' } as RgiModelOutput;
    const fallbackOut = { hsCode: '8517.13.00.00' } as RgiModelOutput;

    const primaryRgi = vi
      .fn<PipelinePorts['runRgiReasoning']>()
      .mockResolvedValueOnce(primaryOut)
      .mockRejectedValueOnce({ statusCode: 429, message: 'Too Many Requests' })
      .mockRejectedValueOnce(new Error('429 rate limited'));
    const fallbackRgi = vi
      .fn<PipelinePorts['runRgiReasoning']>()
      .mockResolvedValueOnce(fallbackOut)
      .mockRejectedValueOnce({ statusCode: 402, message: 'Insufficient credits' });

    const primaryRewrite = vi
      .fn<NonNullable<PipelinePorts['rewriteQueryForTariff']>>()
      .mockRejectedValueOnce({ name: 'AI_APICallError', statusCode: 429 });
    const fallbackRewrite = vi
      .fn<NonNullable<PipelinePorts['rewriteQueryForTariff']>>()
      .mockResolvedValueOnce({
        saDescription: 'resina polietileno',
        candidateHeadings4: ['3901'],
        saTerms: ['polietileno'],
      });

    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const wrapped = createEvalFallbackPorts(
      stubPorts({ runRgiReasoning: primaryRgi, rewriteQueryForTariff: primaryRewrite }),
      stubPorts({ runRgiReasoning: fallbackRgi, rewriteQueryForTariff: fallbackRewrite }),
      'nvidia/nemotron-3.5-super-vl:free',
    );

    const rgiInput = { item: { lineId: '1', description: 'laptop', originCountry: 'CN', cifValue: 100 }, candidates: [], notes: [], deepMode: false };
    expect(await wrapped.ports.runRgiReasoning(rgiInput)).toBe(primaryOut);
    expect(wrapped.getStats()).toEqual({ fallbackSuccesses: 0, fallbackExhausted: false });

    expect(await wrapped.ports.runRgiReasoning(rgiInput)).toBe(fallbackOut);
    expect(
      await wrapped.ports.rewriteQueryForTariff?.({ description: 'PEBD', countryCode: 'VE' }),
    ).toMatchObject({ candidateHeadings4: ['3901'] });
    expect(wrapped.getStats()).toEqual({ fallbackSuccesses: 2, fallbackExhausted: false });

    await expect(wrapped.ports.runRgiReasoning(rgiInput)).rejects.toMatchObject({
      message: '429 rate limited',
    });
    expect(wrapped.getStats()).toEqual({ fallbackSuccesses: 2, fallbackExhausted: true });

    // Once exhausted, fallback is not hammered again on subsequent primary errors
    primaryRgi.mockRejectedValueOnce({ statusCode: 429, message: 'still throttled' });
    await expect(wrapped.ports.runRgiReasoning(rgiInput)).rejects.toMatchObject({
      statusCode: 429,
    });
    expect(fallbackRgi).toHaveBeenCalledTimes(2);
    stderrSpy.mockRestore();
  });

  it('circuit-breaks fallback and logs to stderr on permanent 401/403/404 OpenRouter errors', async () => {
    const primaryRgi = vi
      .fn<PipelinePorts['runRgiReasoning']>()
      .mockRejectedValueOnce({ statusCode: 429, message: 'Too Many Requests' })
      .mockRejectedValueOnce({ statusCode: 429, message: 'Still 429' });
    const fallbackRgi = vi
      .fn<PipelinePorts['runRgiReasoning']>()
      .mockRejectedValueOnce({ statusCode: 404, message: 'Model not found' });

    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const wrapped = createEvalFallbackPorts(
      stubPorts({ runRgiReasoning: primaryRgi }),
      stubPorts({ runRgiReasoning: fallbackRgi }),
      'nvidia/nemotron-3.5-super-vl:free',
    );
    const rgiInput = { item: { lineId: '2', description: 'router', originCountry: 'CN', cifValue: 100 }, candidates: [], notes: [], deepMode: false };

    await expect(wrapped.ports.runRgiReasoning(rgiInput)).rejects.toMatchObject({ statusCode: 429 });
    expect(wrapped.getStats().fallbackExhausted).toBe(true);
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('[FALLBACK-ERROR]'));

    await expect(wrapped.ports.runRgiReasoning(rgiInput)).rejects.toMatchObject({ statusCode: 429 });
    expect(fallbackRgi).toHaveBeenCalledTimes(1);
    stderrSpy.mockRestore();
  });

  it('triggers OpenRouter fallback when real createQueryRewriter hits HTTP 429 with rethrowOnError', async () => {
    vi.stubEnv('NVIDIA_API_KEY', 'nv-test-key');
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test-key');
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('openrouter.ai')) {
        return new Response(
          JSON.stringify({
            id: 'chatcmpl-or',
            object: 'chat.completion',
            choices: [
              {
                index: 0,
                message: {
                  role: 'assistant',
                  content: JSON.stringify({
                    saDescription: 'Disco duro externo SSD portátil',
                    candidateHeadings4: ['8471'],
                    saTerms: ['disco', 'estado', 'solido'],
                  }),
                },
                finish_reason: 'stop',
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 10 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ error: { message: '429 Too Many Requests' } }), {
        status: 429,
        headers: { 'content-type': 'application/json', 'retry-after-ms': '0', 'retry-after': '0' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const configured = configureEvalPipelinePorts(
      (override) =>
        stubPorts({
          rewriteQueryForTariff: createQueryRewriter(
            override ?? { provider: 'nvidia', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b' },
            { rethrowOnError: true },
          ),
        }),
      {
        provider: 'default',
        retrievalOnly: false,
        fallbackOpenRouter: true,
        baseModel: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
        deepModel: 'nvidia/nemotron-3-ultra-550b-a55b',
        openRouterApiKey: 'or-test-key',
      },
    );

    const out = await configured.ports.rewriteQueryForTariff?.({
      description: 'Samsung T7 1TB SSD',
      countryCode: 'VE',
    });
    expect(out?.candidateHeadings4).toEqual(['8471']);
    expect(configured.getFallbackStats().fallbackSuccesses).toBe(1);

    stderrSpy.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
