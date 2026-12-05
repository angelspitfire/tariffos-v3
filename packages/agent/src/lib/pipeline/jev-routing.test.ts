import { describe, expect, it } from 'vitest';
import {
  applySaSectionBoost,
  shouldBlockTier1ForOga,
  shouldBypassMerceologyLlm,
  shouldSkipQueryRewrite,
} from './jev-routing.js';
import type { ItemPreTriageResult } from './pre-gate.js';
import type { TariffCandidateRecord } from './types.js';

const BASE_TRIAGE: ItemPreTriageResult = {
  blocked: false,
  category: 'allowed',
  confidence: 0.95,
  flag: null,
  providerName: 'typesafe-jev',
  latencyMs: 110,
};

describe('jev-routing pure helpers', () => {
  it('bypasses heavy Merceology LLM only when sufficient_for_rgi with high confidence', () => {
    expect(
      shouldBypassMerceologyLlm({
        ...BASE_TRIAGE,
        merceologySufficiency: 'sufficient_for_rgi',
        merceologyConfidence: 0.9,
      }),
    ).toBe(true);
    expect(
      shouldBypassMerceologyLlm({
        ...BASE_TRIAGE,
        merceologySufficiency: 'sufficient_for_rgi',
        merceologyConfidence: 0.7,
      }),
    ).toBe(false);
    expect(
      shouldBypassMerceologyLlm({
        ...BASE_TRIAGE,
        merceologySufficiency: 'missing_material',
        merceologyConfidence: 0.95,
      }),
    ).toBe(false);
  });

  it('applies soft chapter boost when saSectionHint confidence >= 0.85 without dropping candidates', () => {
    const candidates: TariffCandidateRecord[] = [
      { hsCode: '7318.15.00.00', description: 'Steel bolts', adValoremRate: 15, ivaRate: 16, unit: 'kg', permits: [], score: 0.82 },
      { hsCode: '8471.30.90.90', description: 'Laptop', adValoremRate: 16, ivaRate: 16, unit: 'u', permits: [], score: 0.80 },
    ];
    const boosted = applySaSectionBoost(candidates, {
      ...BASE_TRIAGE,
      saSectionHint: 'machinery_84_85',
      saSectionConfidence: 0.92,
    });
    expect(boosted).toHaveLength(2);
    expect(boosted[0]?.hsCode).toBe('8471.30.90.90');
    expect(boosted[0]?.score).toBeCloseTo(0.86, 4);
  });

  it('blocks Tier 1 Fast-Path for high-confidence regulated OGA domains', () => {
    expect(
      shouldBlockTier1ForOga({
        ...BASE_TRIAGE,
        likelyOgaDomain: 'telecom_conatel',
        ogaConfidence: 0.85,
      }),
    ).toBe(true);
    expect(
      shouldBlockTier1ForOga({
        ...BASE_TRIAGE,
        likelyOgaDomain: 'none',
        ogaConfidence: 0.99,
      }),
    ).toBe(false);
  });

  it('skips query rewrite when groundingNeed is missing_physical_specs and candidates already exist', () => {
    const candidates: TariffCandidateRecord[] = [
      { hsCode: '8471.30.90.90', description: 'Laptop', adValoremRate: 16, ivaRate: 16, unit: 'u', permits: [], score: 0.6 },
    ];
    expect(
      shouldSkipQueryRewrite(
        { ...BASE_TRIAGE, groundingNeed: 'missing_physical_specs' },
        candidates,
      ),
    ).toBe(true);
    expect(
      shouldSkipQueryRewrite(
        { ...BASE_TRIAGE, groundingNeed: 'brand_or_model_lookup' },
        candidates,
      ),
    ).toBe(false);
  });
});
