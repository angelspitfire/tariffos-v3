import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryRewriter } from './query-rewriter-adapter.js';

const mockGenerateJson = vi.fn();
const mockGetLlmProvider = vi.fn(() => ({ generateJson: mockGenerateJson }));

vi.mock('@tariffos/ai-client', () => ({
  getLlmProvider: () => mockGetLlmProvider(),
}));

describe('createQueryRewriter', () => {
  beforeEach(() => {
    mockGenerateJson.mockReset();
    mockGetLlmProvider.mockClear();
  });

  it('rewrites a commercial brand query into SA terminology and 4-digit heading hypotheses', async () => {
    mockGenerateJson.mockResolvedValueOnce({
      saDescription: 'Aparato de conmutación de redes para transmisión de datos',
      candidateHeadings4: ['8517'],
      saTerms: ['aparatos', 'conmutacion', 'transmision', 'datos'],
    });

    const rewriter = createQueryRewriter({
      provider: 'nvidia',
      model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    });
    const out = await rewriter({
      description: 'Switch Cisco Catalyst C9200L-24P-4G-E 24 puertos PoE+ administrable',
      countryCode: 'VE',
    });

    expect(out).toEqual({
      saDescription: 'Aparato de conmutación de redes para transmisión de datos',
      candidateHeadings4: ['8517'],
      saTerms: ['aparatos', 'conmutacion', 'transmision', 'datos'],
    });
  });

  it('returns null gracefully when provider throws or times out', async () => {
    mockGenerateJson.mockRejectedValueOnce(new Error('timeout'));

    const rewriter = createQueryRewriter({
      provider: 'nvidia',
      model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    });
    await expect(
      rewriter({ description: 'Ubiquiti UniFi U6-Pro', countryCode: 'VE' }),
    ).resolves.toBeNull();
  });

  it('rethrows transient errors when rethrowOnError option is enabled', async () => {
    const rateErr = Object.assign(new Error('429 Too Many Requests'), { statusCode: 429 });
    mockGenerateJson.mockRejectedValueOnce(rateErr);

    const rewriter = createQueryRewriter(
      { provider: 'nvidia', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b' },
      { rethrowOnError: true },
    );
    await expect(
      rewriter({ description: 'Switch Cisco', countryCode: 'VE' }),
    ).rejects.toMatchObject({ statusCode: 429 });
  });
});
