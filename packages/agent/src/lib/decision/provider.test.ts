import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  defaultProvider,
  hasConfiguredDecisionProvider,
  runMultiChoice,
  type DecisionProvider,
} from './provider.js';

describe('decision provider override selection', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses explicit override over DECISION_PROVIDER env and prefers typesafe-jev in auto mode', () => {
    vi.stubEnv('DECISION_PROVIDER', 'openrouter');
    vi.stubEnv('OPENROUTER_API_KEY', 'or-key');
    vi.stubEnv('TYPESAFE_API_KEY', 'ts-key');

    expect(defaultProvider('typesafe').name).toBe('typesafe-jev');
    expect(defaultProvider('openrouter').name).toBe('openrouter-jev');
    expect(defaultProvider('auto').name).toBe('openrouter-jev');

    vi.stubEnv('DECISION_PROVIDER', '');
    expect(defaultProvider('auto').name).toBe('typesafe-jev');
  });

  it('checks credentials for the overridden provider mode', () => {
    vi.stubEnv('DECISION_PROVIDER', '');
    vi.stubEnv('OPENROUTER_API_KEY', 'or-key');
    vi.stubEnv('TYPESAFE_API_KEY', '');

    expect(hasConfiguredDecisionProvider('openrouter')).toBe(true);
    expect(hasConfiguredDecisionProvider('typesafe')).toBe(false);
    expect(hasConfiguredDecisionProvider('auto')).toBe(true);
    expect(defaultProvider('auto').name).toBe('openrouter-jev');
  });

  it('delegates runMultiChoice to classifyMultiChoice when available and falls back to classifyChoice', async () => {
    const nativeMulti = vi.fn().mockResolvedValue({
      compliance: { choice: 'allowed', confidence: 0.99 },
      groundingNeed: { choice: 'skip', confidence: 0.91 },
    });
    const nativeProvider: DecisionProvider = {
      name: 'mock-native',
      classifyChoice: vi.fn(),
      classifyMultiChoice: nativeMulti,
    };

    const res1 = await runMultiChoice(nativeProvider, {
      state: { product: 'Laptop' },
      questions: {
        compliance: { prompt: 'Compliance?', categories: { allowed: 'ok' } },
        groundingNeed: { prompt: 'Grounding?', categories: { skip: 'no' } },
      },
    });
    expect(nativeMulti).toHaveBeenCalledTimes(1);
    expect(res1.groundingNeed?.choice).toBe('skip');

    const fallbackChoice = vi.fn().mockResolvedValue({ choice: 'allowed', confidence: 0.8 });
    const legacyProvider: DecisionProvider = {
      name: 'mock-legacy',
      classifyChoice: fallbackChoice,
    };
    const res2 = await runMultiChoice(legacyProvider, {
      state: { product: 'Laptop' },
      questions: {
        compliance: { prompt: 'Compliance?', categories: { allowed: 'ok' } },
        groundingNeed: { prompt: 'Grounding?', categories: { skip: 'no', lookup: 'yes' } },
      },
    });
    expect(fallbackChoice).toHaveBeenCalledTimes(2);
    expect(res2.compliance?.choice).toBe('allowed');
  });
});
