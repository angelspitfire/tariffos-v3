import { describe, expect, it, vi } from 'vitest';
import { rescueCandidatesWithQueryRewrite } from './orchestrator-tier2.js';
import type { InvoiceItemInput, PipelinePorts, TariffCandidateRecord } from './types.js';

function makeCandidate(hsCode: string, score = 0.55): TariffCandidateRecord {
  return {
    hsCode,
    description: `Desc ${hsCode}`,
    adValoremRate: 14,
    ivaRate: 16,
    unit: 'u',
    score,
  };
}

const ITEM: InvoiceItemInput = {
  lineId: 'line-1',
  description: 'Resina de polietileno PEBD Dow',
  originCountry: 'CN',
  cifValue: 1000,
};

function basePorts(overrides: Partial<PipelinePorts> = {}): PipelinePorts {
  return {
    findSkuPrecedent: vi.fn(async () => null),
    searchTariffCandidates: vi.fn(async () => []),
    getLegalNotes: vi.fn(async () => []),
    verifyHsCode: vi.fn(async () => null),
    runRgiReasoning: vi.fn(),
    ...overrides,
  };
}

describe('rescueCandidatesWithQueryRewrite', () => {
  it('skips query rewriter when top candidate already meets score threshold >= 0.62', async () => {
    const rewriteQueryForTariff = vi.fn();
    const initial = [makeCandidate('8517.13.00.00', 0.78)];
    const ports = basePorts({ rewriteQueryForTariff });

    const out = await rescueCandidatesWithQueryRewrite(ITEM, initial, ports, 'VE');
    expect(rewriteQueryForTariff).not.toHaveBeenCalled();
    expect(out).toEqual(initial);
  });

  it('queries up to 3 candidateHeadings4 in parallel, keeps max score on duplicates, sorts descending, and prepends rescued candidates', async () => {
    const searchTariffCandidates = vi.fn(async (_cc: string, query: string) => {
      if (query.startsWith('3907')) {
        return [makeCandidate('3907.10.91.00', 0.52), makeCandidate('3901.10.20.90', 0.41)];
      }
      if (query.startsWith('3901')) {
        return [makeCandidate('3901.10.20.90', 0.79), makeCandidate('3907.10.91.00', 0.61)];
      }
      if (query.startsWith('3902')) return [makeCandidate('3902.10.20.00', 0.65)];
      return [];
    });

    const rewriteQueryForTariff = vi.fn(async () => ({
      saDescription: 'Polietileno de densidad inferior a 0.94',
      candidateHeadings4: [' 3907 ', '3907', '', '3901', '3902', '3903'],
      saTerms: ['polietileno', 'formas', 'primarias'],
    }));

    const initial = [makeCandidate('3907.10.91.00', 0.45), makeCandidate('3926.90.90.00', 0.35)];
    const ports = basePorts({ rewriteQueryForTariff, searchTariffCandidates });

    const out = await rescueCandidatesWithQueryRewrite(ITEM, initial, ports, 'VE');

    expect(searchTariffCandidates).toHaveBeenCalledTimes(3);
    expect(searchTariffCandidates.mock.calls.map((c) => c[1].slice(0, 4))).toEqual([
      '3907',
      '3901',
      '3902',
    ]);
    expect(out.map((c) => c.hsCode)).toEqual([
      '3901.10.20.90',
      '3902.10.20.00',
      '3907.10.91.00',
      '3926.90.90.00',
    ]);
    expect(out[0]?.score).toBe(0.79);
    expect(out[2]?.score).toBe(0.61);
  });

  it('handles empty/whitespace rewrites, rewrite rejections, and exact 0.62 threshold vs 0.58 trigger safely', async () => {
    const rewriteAtThreshold = vi.fn();
    await rescueCandidatesWithQueryRewrite(
      ITEM,
      [makeCandidate('3901.10.20.90', 0.62)],
      basePorts({ rewriteQueryForTariff: rewriteAtThreshold }),
      'VE',
    );
    expect(rewriteAtThreshold).not.toHaveBeenCalled();

    const rewriteBelowThreshold = vi.fn(async () => null);
    await rescueCandidatesWithQueryRewrite(
      ITEM,
      [makeCandidate('3901.10.20.90', 0.58)],
      basePorts({ rewriteQueryForTariff: rewriteBelowThreshold }),
      'VE',
    );
    expect(rewriteBelowThreshold).toHaveBeenCalledTimes(1);

    const searchOnEmpty = vi.fn();
    const initial = [makeCandidate('3920.10.00.00', 0.4)];
    const outBlank = await rescueCandidatesWithQueryRewrite(
      ITEM,
      initial,
      basePorts({
        rewriteQueryForTariff: vi.fn(async () => ({
          saDescription: '   ',
          candidateHeadings4: [],
          saTerms: ['  '],
        })),
        searchTariffCandidates: searchOnEmpty,
      }),
      'VE',
    );
    expect(searchOnEmpty).not.toHaveBeenCalled();
    expect(outBlank).toEqual(initial);

    const outRejected = await rescueCandidatesWithQueryRewrite(
      ITEM,
      initial,
      basePorts({
        rewriteQueryForTariff: vi.fn(async () => {
          throw new Error('rewriter unavailable');
        }),
      }),
      'VE',
    );
    expect(outRejected).toEqual(initial);
  });

  it('keeps working if one heading retrieval throws and falls back to 1 headingless query when candidateHeadings4 is empty', async () => {
    const searchTariffCandidates = vi
      .fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce([makeCandidate('3901.10.20.90', 0.75)]);

    const portsTwoHeadings = basePorts({
      rewriteQueryForTariff: vi.fn(async () => ({
        saDescription: 'Polietileno PEBD',
        candidateHeadings4: ['3907', '3901'],
        saTerms: ['polietileno'],
      })),
      searchTariffCandidates,
    });

    const out = await rescueCandidatesWithQueryRewrite(
      ITEM,
      [makeCandidate('3920.10.00.00', 0.4)],
      portsTwoHeadings,
      'VE',
    );
    expect(out.map((c) => c.hsCode)).toEqual(['3901.10.20.90', '3920.10.00.00']);

    const singleSearch = vi.fn(async () => [makeCandidate('8504.40.90.00', 0.71)]);
    const portsNoHeadings = basePorts({
      rewriteQueryForTariff: vi.fn(async () => ({
        saDescription: 'Convertidor estatico solar',
        candidateHeadings4: [],
        saTerms: ['convertidor', 'estatico'],
      })),
      searchTariffCandidates: singleSearch,
    });
    const outNoHeadings = await rescueCandidatesWithQueryRewrite(ITEM, [], portsNoHeadings, 'VE');
    expect(singleSearch).toHaveBeenCalledTimes(1);
    expect(outNoHeadings.map((c) => c.hsCode)).toEqual(['8504.40.90.00']);
  });
});
