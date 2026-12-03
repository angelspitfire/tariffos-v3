import { describe, expect, it } from 'vitest';
import { applyInsufficientSpecGuard, INSUFFICIENT_SPEC_SOURCE } from './insufficient-spec-guard.js';
import type { InvoiceItemInput, RgiModelOutput, TariffCandidateRecord } from './types.js';

function makeCandidate(hsCode: string, description: string): TariffCandidateRecord {
  return {
    hsCode,
    description,
    adValoremRate: 14,
    ivaRate: 16,
    unit: 'kg',
  };
}

function makeRgi(hsCode = '2918.14.00.00'): RgiModelOutput {
  return {
    hsCode,
    confidenceLevel: 'Alto',
    confidencePct: 90,
    confidenceReason: 'Ácido cítrico de constitución química definida',
    rgiSteps: [],
    alternatives: [],
    rejected: [],
    flags: [],
    unresolved: [],
    modelUsed: 'test-model',
  };
}

describe('applyInsufficientSpecGuard — cross-chapter chemical purity ambiguity', () => {
  it('caps confidence, injects formulation alternative, and requests COA for ve-amb-11 without purity evidence', () => {
    const item: InvoiceItemInput = {
      lineId: 've-amb-11',
      description: 'Ácido cítrico en sacos de 25 kg grado alimenticio',
      originCountry: 'CN',
      cifValue: 5000,
    };
    const candidates = [
      makeCandidate('2918.14.00.00', 'Ácido cítrico'),
      makeCandidate('2106.90.90.00', 'Las demás preparaciones alimenticias'),
    ];

    const guarded = applyInsufficientSpecGuard(item, makeRgi('2918.14.00.00'), candidates);

    expect(guarded.confidencePct).toBeLessThanOrEqual(68);
    expect(guarded.confidenceLevel).toBe('Medio');
    expect(guarded.alternatives.some((a) => a.code === '2106.90.90.00')).toBe(true);
    expect(guarded.unresolved.some((u) => u.source === INSUFFICIENT_SPEC_SOURCE)).toBe(true);
  });

  it('caps confidence on bulk commercial food-grade chemicals in Cap. 28/29 even when formulation candidates are absent', () => {
    const item: InvoiceItemInput = {
      lineId: 've-amb-11-single',
      description: 'Ácido cítrico en sacos de 25 kg grado alimenticio',
      originCountry: 'CN',
      cifValue: 5000,
    };
    const guarded = applyInsufficientSpecGuard(item, makeRgi('2918.14.00.00'), [
      makeCandidate('2918.14.00.00', 'Ácido cítrico'),
    ]);

    expect(guarded.confidencePct).toBeLessThanOrEqual(68);
    expect(guarded.confidenceLevel).toBe('Medio');
    expect(guarded.unresolved.length).toBeGreaterThan(0);
  });

  it('does NOT cap confidence when chemical purity (99.5%, p.a., sin mezclar, CAS) is declared, nor on industrial sack goods without Cap 21/38 candidates', () => {
    const candidates = [
      makeCandidate('2918.14.00.00', 'Ácido cítrico'),
      makeCandidate('2106.90.90.00', 'Las demás preparaciones alimenticias'),
    ];

    for (const desc of [
      'Ácido cítrico 99.5% en sacos de 25 kg',
      'Ácido cítrico p.a. en frasco de 1 kg',
      'Vitamina C ácido L-ascórbico puro en polvo sin mezclar grado farmacéutico',
    ]) {
      const res = applyInsufficientSpecGuard(
        { lineId: desc, description: desc, originCountry: 'CN', cifValue: 5000 },
        makeRgi('2918.14.00.00'),
        candidates,
      );
      expect(res.confidencePct).toBe(90);
      expect(res.confidenceLevel).toBe('Alto');
      expect(res.unresolved).toHaveLength(0);
    }

    const industrialSack = applyInsufficientSpecGuard(
      { lineId: 'soda', description: 'Soda cáustica en escamas en sacos de 25 kg', originCountry: 'US', cifValue: 2000 },
      makeRgi('2815.11.00.00'),
      [makeCandidate('2815.11.00.00', 'Hidróxido de sodio sólido')],
    );
    expect(industrialSack.confidencePct).toBe(90);
    expect(industrialSack.confidenceLevel).toBe('Alto');
  });

  it('deduplicates alternatives and unresolved entries and preserves Bajo (<60) vs Medio (60-68) confidence levels', () => {
    const item: InvoiceItemInput = {
      lineId: 've-amb-11',
      description: 'Ácido cítrico en sacos de 25 kg grado alimenticio',
      originCountry: 'CN',
      cifValue: 5000,
    };
    const dupCandidates = [
      makeCandidate('2918.14.00.00', 'Ácido cítrico'),
      makeCandidate('2106.90.90.00', 'Prep alimenticia'),
      makeCandidate('2106909000', 'Prep alimenticia duplicada'),
    ];

    const lowInput: RgiModelOutput = {
      ...makeRgi('2918.14.00.00'),
      confidencePct: 55,
      confidenceLevel: 'Bajo',
      unresolved: [{ item: 'Prev', source: INSUFFICIENT_SPEC_SOURCE, resolved: false }],
    };
    const lowOut = applyInsufficientSpecGuard(item, lowInput, dupCandidates);
    expect(lowOut.confidencePct).toBe(55);
    expect(lowOut.confidenceLevel).toBe('Bajo');
    expect(lowOut.alternatives.filter((a) => a.code === '2106.90.90.00')).toHaveLength(1);
    expect(lowOut.unresolved).toHaveLength(1);

    const medOut = applyInsufficientSpecGuard(item, { ...makeRgi('2918.14.00.00'), confidencePct: 65 }, dupCandidates);
    expect(medOut.confidencePct).toBe(65);
    expect(medOut.confidenceLevel).toBe('Medio');
  });

  it('caps confidence and injects unified lexical trap question when Tier 2 runs on prohibited generic terms', () => {
    const guarded = applyInsufficientSpecGuard(
      { lineId: 'gen-1', description: 'repuestos varios para máquina', originCountry: 'US', cifValue: 1200 },
      makeRgi('8479.89.99.00'),
      [],
    );
    expect(guarded.confidencePct).toBeLessThanOrEqual(68);
    expect(guarded.confidenceLevel).toBe('Medio');
    expect(guarded.unresolved[0]?.source).toBe(INSUFFICIENT_SPEC_SOURCE);
    expect(guarded.unresolved[0]?.item).toMatch(/repuestos|genéricos/i);
  });
});
