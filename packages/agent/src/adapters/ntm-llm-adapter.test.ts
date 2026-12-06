import { describe, expect, it, vi } from 'vitest';
import type { LlmProviderPort } from '@tariffos/ai-client';
import { createNtmDisambiguator } from './ntm-llm-adapter.js';

describe('createNtmDisambiguator', () => {
  it('calls injected LlmProviderPort.generateJson with bounded prompt and returns assessments', async () => {
    const generateJson = vi.fn().mockResolvedValue({
      assessments: [
        {
          code: 'RL-3',
          applicability: 'conditional_exempt',
          rationale: 'Uso industrial excluido del permiso sanitario humano.',
          preShipmentAction: 'Declarar uso industrial en expediente.',
        },
      ],
    });
    const fakeProvider = { name: 'mock', generateJson } as unknown as LlmProviderPort;

    const disambiguate = createNtmDisambiguator(undefined, fakeProvider);
    const out = await disambiguate({
      hsCode: '2918.14.00.00',
      productDescription: 'Ácido cítrico grado industrial',
      originCountry: 'CN',
      countryCode: 'VE',
      legalRegimeNote: 'RL-3 solo uso humano',
      permits: [{ code: 'RL-3', organism: 'MPPS', name: 'Permiso Sanitario', mandatory: true }],
    });

    expect(generateJson).toHaveBeenCalledTimes(1);
    expect(out).toHaveLength(1);
    expect(out[0]?.applicability).toBe('conditional_exempt');
  });

  it('fails open with empty array when provider throws', async () => {
    const generateJson = vi.fn().mockRejectedValue(new Error('network error'));
    const fakeProvider = { name: 'mock', generateJson } as unknown as LlmProviderPort;

    const disambiguate = createNtmDisambiguator(undefined, fakeProvider);
    const out = await disambiguate({
      hsCode: '2918.14.00.00',
      productDescription: 'Ácido cítrico',
      originCountry: 'CN',
      countryCode: 'VE',
      permits: [{ code: 'RL-3', organism: 'MPPS', name: 'Permiso Sanitario', mandatory: true }],
    });

    expect(out).toEqual([]);
  });
});
