import { describe, expect, it } from 'vitest';
import { ADMIN_LLM_PRESETS } from '../llm-catalog.js';
import {
  computeAvgTokensPerClassification,
  estimateTokenCostUsd,
} from '../llm-pricing.js';

describe('llm-pricing', () => {
  it('estimates USD cost from known OpenRouter model rates', () => {
    // nvidia/nemotron-3.5-super-vl: $0.15 / 1M in, $0.47 / 1M out
    const cost = estimateTokenCostUsd('nvidia/nemotron-3.5-super-vl', 4_000, 1_000);
    expect(cost).toBeCloseTo(0.00107, 6);
  });

  it('uses fallback pricing when model id is unknown or null', () => {
    const cost = estimateTokenCostUsd(null, 1_000_000, 1_000_000);
    expect(cost).toBeCloseTo(0.62, 4);
  });

  it('computes average tokens per classification safely (zero-safe)', () => {
    expect(computeAvgTokensPerClassification(4000, 1000, 0)).toBe(0);
    expect(computeAvgTokensPerClassification(12000, 3000, 3)).toBe(5000);
  });

  it('prices Gemini 4 family models accurately and exposes them in Google/OpenRouter presets', () => {
    expect(estimateTokenCostUsd('gemini-4-hydrogen', 1_000_000, 1_000_000)).toBeCloseTo(9.0, 4);
    expect(estimateTokenCostUsd('google/gemini-4-neon', 1_000_000, 1_000_000)).toBeCloseTo(18.0, 4);
    expect(estimateTokenCostUsd('gemini-4-argon', 1_000_000, 1_000_000)).toBeCloseTo(24.0, 4);
    expect(estimateTokenCostUsd('google/gemini-4-carbon', 1_000_000, 1_000_000)).toBeCloseTo(24.0, 4);

    const googleIds = ADMIN_LLM_PRESETS.google.map((p) => p.id);
    expect(googleIds).toContain('gemini-4-hydrogen');
    expect(googleIds).toContain('gemini-4-neon');
    expect(googleIds).not.toContain('gemini-2.5-flash');
  });
});