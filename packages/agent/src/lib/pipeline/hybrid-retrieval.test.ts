import { describe, expect, it, vi } from 'vitest';
import {
  expandSiblingsForRgi,
  filterLegalNotesByChapter,
  fuseHybridTariffCandidates,
  retrieveHybridCandidates,
} from './hybrid-retrieval.js';
import { MAX_CANDIDATES_FOR_LLM, type LegalNoteRecord, type TariffCandidateRecord } from './types.js';

const LAPTOP: TariffCandidateRecord = {
  hsCode: '8471.30.90.90',
  description: 'Portable automatic data processing machines <=10kg',
  adValoremRate: 16,
  ivaRate: 16,
  unit: 'u',
  permits: ['CONATEL'],
  score: 0.72,
};

const MONITOR: TariffCandidateRecord = {
  hsCode: '8528.52.00.00',
  description: 'Monitors capable of connecting to an ADP machine',
  adValoremRate: 16,
  ivaRate: 16,
  unit: 'u',
  score: 0.68,
};

const WATCH: TariffCandidateRecord = {
  hsCode: '9102.19.00.00',
  description: 'Wrist-watches electrically operated, other',
  adValoremRate: 20,
  ivaRate: 16,
  unit: 'u',
  score: 0.75,
};

describe('fuseHybridTariffCandidates', () => {
  it('promotes candidates ranked high in both vector and lexical lists via RRF', () => {
    const fused = fuseHybridTariffCandidates([MONITOR, LAPTOP], [LAPTOP, WATCH]);

    expect(fused[0]?.hsCode).toBe('8471.30.90.90');
    expect(fused).toHaveLength(3);
    expect(fused[0]?.score).toBeGreaterThan(fused[1]?.score ?? 0);
  });

  it('deduplicates codes regardless of dot formatting and preserves permits metadata', () => {
    const vectorLaptop: TariffCandidateRecord = {
      ...LAPTOP,
      hsCode: '8471309090',
      permits: undefined,
    };
    const fused = fuseHybridTariffCandidates([vectorLaptop], [LAPTOP]);

    expect(fused).toHaveLength(1);
    expect(fused[0]?.hsCode).toBe('8471.30.90.90');
    expect(fused[0]?.permits).toEqual(['CONATEL']);
    expect(fused[0]?.score).toBeLessThanOrEqual(0.84);
  });

  it('drops low-similarity vector noise (< 0.30) when lexical candidates exist and caps non-exact RRF scores', () => {
    const noisyVectorHit: TariffCandidateRecord = {
      hsCode: '3701.30.22.00',
      description: 'Placas fotográficas planas',
      adValoremRate: 14,
      ivaRate: 16,
      unit: 'u',
      score: 0.1527,
    };
    const smartphoneFts: TariffCandidateRecord = {
      hsCode: '8517.13.00.00',
      description: 'Teléfonos inteligentes (smartphones)',
      adValoremRate: 16,
      ivaRate: 16,
      unit: 'u',
      score: 0.74,
    };

    const fused = fuseHybridTariffCandidates([noisyVectorHit], [smartphoneFts]);
    expect(fused.map((c) => c.hsCode)).toEqual(['8517.13.00.00']);
    expect(fused[0]?.score).toBeLessThanOrEqual(0.84);
  });

  it('preserves isBK, isBIT, and customsFeeRate when merging vector and lexical metadata', () => {
    const vectorLaptop: TariffCandidateRecord = {
      ...LAPTOP,
      customsFeeRate: 1,
      isBK: true,
      isBIT: false,
    };
    const lexicalLaptop: TariffCandidateRecord = {
      ...LAPTOP,
      permits: ['CONATEL'],
    };

    const fused = fuseHybridTariffCandidates([vectorLaptop], [lexicalLaptop]);
    expect(fused[0]?.customsFeeRate).toBe(1);
    expect(fused[0]?.isBK).toBe(true);
    expect(fused[0]?.isBIT).toBe(false);
    expect(fused[0]?.permits).toEqual(['CONATEL']);
  });

  it('caps high-similarity vector-only candidates at 0.84 while preserving lexical exact-code scores', () => {
    const highVectorOnly: TariffCandidateRecord = {
      ...LAPTOP,
      score: 0.95,
    };
    const exactLexical: TariffCandidateRecord = {
      ...WATCH,
      score: 0.95,
    };

    const vectorOnlyFused = fuseHybridTariffCandidates([highVectorOnly], []);
    expect(vectorOnlyFused[0]?.score).toBeLessThanOrEqual(0.84);

    const exactLexicalFused = fuseHybridTariffCandidates([], [exactLexical]);
    expect(exactLexicalFused[0]?.score).toBe(0.95);
  });

  it('keeps weak noisy dual-list hits below 0.62 so query rewriter can trigger while strong dual-list hits stay >= 0.62', () => {
    const weakVector: TariffCandidateRecord = {
      hsCode: '3907.10.91.00',
      description: 'Las demás resinas poliacetales',
      adValoremRate: 14,
      ivaRate: 16,
      unit: 'u',
      score: 0.34,
    };
    const weakLexical: TariffCandidateRecord = {
      ...weakVector,
      score: 0.48,
    };

    const weakFused = fuseHybridTariffCandidates([weakVector], [weakLexical]);
    expect(weakFused[0]?.score).toBeLessThan(0.62);

    const strongDual = fuseHybridTariffCandidates(
      [{ ...LAPTOP, score: 0.74 }],
      [{ ...LAPTOP, score: 0.72 }],
    );
    expect(strongDual[0]?.score).toBeGreaterThanOrEqual(0.62);
    expect(strongDual[0]?.score).toBeLessThanOrEqual(0.84);
  });

  it('deduplicates same-list repeats, sanitizes out-of-range/NaN scores, and preserves 0.92 boundary', () => {
    const exactBoundary = fuseHybridTariffCandidates([], [{ ...LAPTOP, score: 0.92 }]);
    expect(exactBoundary[0]?.score).toBe(0.92);

    const repeatedLexical = fuseHybridTariffCandidates(
      [{ ...LAPTOP, score: 0.5 }],
      [
        { ...LAPTOP, permits: ['CONATEL'], score: 0.92 },
        { ...LAPTOP, hsCode: '8471309090', permits: undefined, score: 0.4 },
      ],
    );
    expect(repeatedLexical).toHaveLength(1);
    expect(repeatedLexical[0]?.score).toBe(0.92);
    expect(repeatedLexical[0]?.permits).toEqual(['CONATEL']);

    const sanitized = fuseHybridTariffCandidates(
      [
        { ...LAPTOP, score: -0.5 },
        { ...MONITOR, score: Number.NaN },
      ],
      [{ ...WATCH, score: 1.4 }],
    );
    for (const entry of sanitized) {
      expect(entry.score).toBeGreaterThanOrEqual(0);
      expect(entry.score).toBeLessThanOrEqual(1);
    }

    const noNumericScores = fuseHybridTariffCandidates(
      [{ ...LAPTOP, score: undefined }],
      [{ ...LAPTOP, score: undefined }],
    );
    expect(noNumericScores[0]?.score).toBeLessThanOrEqual(0.84);
    expect(noNumericScores[0]?.score).toBeGreaterThan(0);
  });
});

describe('filterLegalNotesByChapter', () => {
  it('keeps matching 2-digit chapters and general/section notes while excluding other chapters', () => {
    const notes: LegalNoteRecord[] = [
      { ref: 'Cap. 84 Nota 5(B)', text: 'ADP machines rule', chapter: '84' },
      { ref: 'Capítulo 85 Nota 1', text: 'Exclusions for electrical machinery' },
      { ref: 'Sección XVI Nota 2', text: 'Parts classification rule' },
      { ref: 'Cap. 91 Nota 2', text: 'Watch cases rule' },
    ];

    const filtered = filterLegalNotesByChapter(notes, ['8471.30.90.90']);
    expect(filtered.map((n) => n.ref)).toEqual(['Cap. 84 Nota 5(B)', 'Sección XVI Nota 2']);
  });
});

describe('retrieveHybridCandidates', () => {
  it('merges vector and lexical ports and falls back cleanly when vector port fails', async () => {
    const merged = await retrieveHybridCandidates(
      {
        searchTariffCandidates: vi.fn().mockResolvedValue([LAPTOP, WATCH]),
        searchVectorCandidates: vi.fn().mockResolvedValue([LAPTOP, MONITOR]),
      },
      'VE',
      'MacBook Pro 14',
    );
    expect(merged[0]?.hsCode).toBe('8471.30.90.90');
    expect(merged).toHaveLength(3);

    const fallback = await retrieveHybridCandidates(
      {
        searchTariffCandidates: vi.fn().mockResolvedValue([LAPTOP]),
        searchVectorCandidates: vi.fn().mockRejectedValue(new Error('pgvector timeout')),
      },
      'VE',
      'MacBook Pro 14',
    );
    expect(fallback).toEqual([LAPTOP]);
  });
});

describe('expandSiblingsForRgi', () => {
  it('prioritizes top-2 prefix siblings ahead of heading-wide siblings so residual leaves stay within MAX_CANDIDATES_FOR_LLM', async () => {
    const initialCandidates: TariffCandidateRecord[] = Array.from({ length: 12 }, (_, i) => ({
      ...LAPTOP,
      hsCode: `8504.40.10.${String(i + 1).padStart(2, '0')}`,
      score: 0.8 - i * 0.01,
    }));
    const lowPriorityHeadingSiblings: TariffCandidateRecord[] = Array.from({ length: 26 }, (_, i) => ({
      ...LAPTOP,
      hsCode: `8504.10.00.${String(i + 10).padStart(2, '0')}`,
      description: `Balasto ${i}`,
    }));
    const primaryResidual: TariffCandidateRecord = {
      ...LAPTOP,
      hsCode: '8504.40.90.00',
      description: 'Convertidores estáticos › Los demás',
    };

    const expanded = await expandSiblingsForRgi(
      {
        expandSiblingSubheadings: vi.fn().mockResolvedValue([
          ...lowPriorityHeadingSiblings,
          primaryResidual,
        ]),
      },
      'VE',
      initialCandidates,
    );

    expect(expanded.length).toBeLessThanOrEqual(MAX_CANDIDATES_FOR_LLM);
    expect(expanded.some((c) => c.hsCode === '8504.40.90.00')).toBe(true);
  });

  it('retains trailing candidates[12..], matches .29/.39/.49/.91 residuals, and matches "Los demás, ..." after ancestry', async () => {
    const firstTwelve: TariffCandidateRecord[] = Array.from({ length: 12 }, (_, i) => ({
      ...LAPTOP,
      hsCode: `8501.10.10.${String(i + 1).padStart(2, '0')}`,
      description: `Motores › De corriente continua ${i}`,
    }));
    const trailingFourteenth: TariffCandidateRecord = {
      ...LAPTOP,
      hsCode: '3907.10.91.00',
      description: 'Poliacetales › Las demás resinas en bloques',
    };
    const qualifiedResidual: TariffCandidateRecord = {
      ...LAPTOP,
      hsCode: '8501.10.29.00',
      description: 'Motores › Los demás, de corriente alterna',
    };
    const secondary39Residual: TariffCandidateRecord = {
      ...LAPTOP,
      hsCode: '8506.10.39.00',
      description: 'Pilas › Las demás cilíndricas',
    };

    const expanded = await expandSiblingsForRgi(
      {
        expandSiblingSubheadings: vi.fn().mockResolvedValue([qualifiedResidual, secondary39Residual]),
      },
      'VE',
      [...firstTwelve, { ...LAPTOP, hsCode: '8506.10.10.00' }, trailingFourteenth],
    );

    expect(expanded.some((c) => c.hsCode === '8501.10.29.00')).toBe(true);
    expect(expanded.some((c) => c.hsCode === '8506.10.39.00')).toBe(true);
    expect(expanded.some((c) => c.hsCode === '3907.10.91.00')).toBe(true);
  });

  it('preserves up to 6 distinct 6-digit siblings under top heading ahead of excess primarySpecifics', async () => {
    const initialCandidates: TariffCandidateRecord[] = Array.from({ length: 12 }, (_, i) => ({
      ...LAPTOP,
      hsCode: `8504.40.10.${String(i + 10).padStart(2, '0')}`,
      score: 0.7 - i * 0.01,
    }));
    const primarySpecifics: TariffCandidateRecord[] = Array.from({ length: 28 }, (_, i) => ({
      ...LAPTOP,
      hsCode: `8504.40.2${String(Math.floor(i / 10))}.${String(10 + (i % 10)).padStart(2, '0')}`,
      description: `Especifico ${i + 1}`,
    }));
    const sameHeadingCandidates: TariffCandidateRecord[] = [
      { ...LAPTOP, hsCode: '8504.10.00.00', description: 'Balastos' },
      { ...LAPTOP, hsCode: '8504.10.00.90', description: 'Balastos otro' },
      { ...LAPTOP, hsCode: '8504.21.00.00', description: 'Transformador <= 650 kVA' },
      { ...LAPTOP, hsCode: '8504.22.00.00', description: 'Transformador 650-10000 kVA' },
      { ...LAPTOP, hsCode: '8504.23.00.00', description: 'Transformador > 10000 kVA' },
      { ...LAPTOP, hsCode: '8504.31.00.00', description: 'Transformador <= 1 kVA' },
      { ...LAPTOP, hsCode: '8504.32.00.00', description: 'Transformador 1-16 kVA' },
      { ...LAPTOP, hsCode: '8504.33.00.00', description: 'Transformador 16-500 kVA' },
    ];

    const expanded = await expandSiblingsForRgi(
      {
        expandSiblingSubheadings: vi.fn().mockResolvedValue([
          ...primarySpecifics,
          ...sameHeadingCandidates,
        ]),
      },
      'VE',
      initialCandidates,
    );

    expect(expanded.length).toBeLessThanOrEqual(MAX_CANDIDATES_FOR_LLM);
    expect(expanded.some((c) => c.hsCode === '8504.21.00.00')).toBe(true);
    expect(expanded.some((c) => c.hsCode === '8504.32.00.00')).toBe(true);
    expect(expanded.some((c) => c.hsCode === '8504.33.00.00')).toBe(false);
    expect(expanded.some((c) => c.hsCode === '8504.10.00.90')).toBe(false);
  });
});
