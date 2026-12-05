import { describe, expect, it, vi } from 'vitest';

const systemOneMock = vi.fn();

vi.mock('@typesafe-ai/sdk', () => ({
  choice: (prompt: string, categories: Record<string, string>) => ({ prompt, categories }),
  TypeSafeClient: class {
    systemOne = systemOneMock;
  },
}));

describe('typesafeProvider answer normalization', () => {
  it('sets confidence to 0 when substituting a fallback choice not present in categories', async () => {
    process.env.TYPESAFE_API_KEY = 'test-key';
    systemOneMock.mockResolvedValue({
      answers: {
        merceologySufficiency: { choice: 'unknown_hallucinated_label', confidence: 0.92 },
        saSectionHint: { choice: 'machinery_84_85', confidence: 0.88 },
      },
    });

    const { typesafeProvider } = await import('./typesafe-adapter.js');
    const provider = typesafeProvider();
    const out = await provider.classifyMultiChoice!({
      state: { product: 'Laptop', origin: 'CN', jurisdiction: 'VE' },
      questions: {
        merceologySufficiency: {
          prompt: 'Sufficiency?',
          categories: { sufficient_for_rgi: 'Sufficient', missing_material: 'Missing material' },
        },
        saSectionHint: {
          prompt: 'Section?',
          categories: { other: 'Other', machinery_84_85: 'Machinery' },
        },
      },
    });

    expect(out.merceologySufficiency).toEqual({ choice: 'sufficient_for_rgi', confidence: 0 });
    expect(out.saSectionHint).toEqual({ choice: 'machinery_84_85', confidence: 0.88 });
  });
});
