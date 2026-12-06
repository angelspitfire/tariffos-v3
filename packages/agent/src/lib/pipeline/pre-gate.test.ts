import { describe, expect, it, vi } from 'vitest';
import type { DecisionProvider } from '../decision/provider.js';
import { runCompliancePreGate, runItemPreTriage } from './pre-gate.js';

describe('runCompliancePreGate', () => {
  const item = {
    lineId: 'L1',
    description: 'Precursor químico industrial',
    originCountry: 'CN',
    cifValue: 1000,
  };

  it('passes through when provider is undefined or category is allowed', async () => {
    await expect(runCompliancePreGate(item, 'VE')).resolves.toMatchObject({
      blocked: false,
      category: 'allowed',
      flag: null,
    });

    const provider: DecisionProvider = {
      name: 'mock',
      classifyChoice: vi.fn().mockResolvedValue({ choice: 'allowed', confidence: 0.99 }),
    };
    await expect(runCompliancePreGate(item, 'VE', provider)).resolves.toMatchObject({
      blocked: false,
      category: 'allowed',
    });
  });

  it('blocks when prohibited/restricted confidence meets threshold and degrades safely on provider error', async () => {
    const blockingProvider: DecisionProvider = {
      name: 'mock',
      classifyChoice: vi.fn().mockResolvedValue({ choice: 'prohibited_tariff', confidence: 0.9 }),
    };
    const blocked = await runCompliancePreGate(item, 'VE', blockingProvider);
    expect(blocked.blocked).toBe(true);
    expect(blocked.flag?.type).toBe('blocking');

    const failingProvider: DecisionProvider = {
      name: 'mock',
      classifyChoice: vi.fn().mockRejectedValue(new Error('SDK timeout')),
    };
    await expect(runCompliancePreGate(item, 'VE', failingProvider)).resolves.toEqual({
      blocked: false,
      category: 'allowed',
      confidence: 0,
      flag: null,
    });
  });

  it('evaluates compliance, groundingNeed, and rgiComplexity in one classifyMultiChoice call', async () => {
    const multiProvider: DecisionProvider = {
      name: 'typesafe-jev',
      classifyChoice: vi.fn(),
      classifyMultiChoice: vi.fn().mockResolvedValue({
        compliance: { choice: 'allowed', confidence: 0.98 },
        groundingNeed: { choice: 'brand_or_model_lookup', confidence: 0.91 },
        rgiComplexity: { choice: 'ambiguous_notes', confidence: 0.87 },
        merceologySufficiency: { choice: 'sufficient_for_rgi', confidence: 0.93 },
        saSectionHint: { choice: 'machinery_84_85', confidence: 0.95 },
        likelyOgaDomain: { choice: 'telecom_conatel', confidence: 0.89 },
      }),
    };

    const triage = await runItemPreTriage(item, 'VE', multiProvider);
    expect(multiProvider.classifyMultiChoice).toHaveBeenCalledTimes(1);
    expect(triage.blocked).toBe(false);
    expect(triage.groundingNeed).toBe('brand_or_model_lookup');
    expect(triage.rgiComplexity).toBe('ambiguous_notes');
    expect(triage.merceologySufficiency).toBe('sufficient_for_rgi');
    expect(triage.merceologyConfidence).toBe(0.93);
    expect(triage.saSectionHint).toBe('machinery_84_85');
    expect(triage.saSectionConfidence).toBe(0.95);
    expect(triage.likelyOgaDomain).toBe('telecom_conatel');
    expect(triage.ogaConfidence).toBe(0.89);
    expect(triage.providerName).toBe('typesafe-jev');
    expect(triage.latencyMs).toBeGreaterThanOrEqual(0);
  });
});
