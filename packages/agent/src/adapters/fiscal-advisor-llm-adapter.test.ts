import { describe, expect, it, vi } from 'vitest';
import type { LlmProviderPort } from '@tariffos/ai-client';
import { createFiscalAdvisor } from './fiscal-advisor-llm-adapter.js';

describe('createFiscalAdvisor', () => {
  it('enriches fiscal proposals using injected LlmProviderPort', async () => {
    const generateJson = vi.fn().mockResolvedValue({
      enrichments: [
        {
          id: 'agreement-ve-BR-8421210000',
          rationale: 'Verificar norma de origen MERCOSUR/ACE-59.',
          requiredDocument: 'Certificado de Origen MERCOSUR',
        },
      ],
    });
    const fakeProvider = { name: 'mock', generateJson } as unknown as LlmProviderPort;

    const advise = createFiscalAdvisor(undefined, fakeProvider);
    const out = await advise({
      hsCode: '8421.21.00.00',
      productDescription: 'Filtro industrial',
      originCountry: 'BR',
      countryCode: 'VE',
      proposals: [
        {
          id: 'agreement-ve-BR-8421210000',
          kind: 'trade_agreement',
          title: 'MERCOSUR',
          referenceCode: 'ACE-59',
          requiredDocument: 'Certificado',
          rationale: 'Base',
          status: 'pending_broker_approval',
        },
      ],
    });

    expect(generateJson).toHaveBeenCalledTimes(1);
    expect(out[0]?.requiredDocument).toBe('Certificado de Origen MERCOSUR');
  });

  it('fails open when provider errors', async () => {
    const generateJson = vi.fn().mockRejectedValue(new Error('offline'));
    const fakeProvider = { name: 'mock', generateJson } as unknown as LlmProviderPort;
    const advise = createFiscalAdvisor(undefined, fakeProvider);
    const out = await advise({
      hsCode: '8421.21.00.00',
      productDescription: 'Filtro',
      originCountry: 'BR',
      countryCode: 'VE',
      proposals: [],
    });
    expect(out).toEqual([]);
  });
});
