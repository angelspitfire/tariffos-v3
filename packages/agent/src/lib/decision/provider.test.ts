import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultProvider, hasConfiguredDecisionProvider } from './provider.js';

describe('decision provider override selection', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses explicit override over DECISION_PROVIDER env', () => {
    vi.stubEnv('DECISION_PROVIDER', 'openrouter');
    vi.stubEnv('OPENROUTER_API_KEY', 'or-key');
    vi.stubEnv('TYPESAFE_API_KEY', 'ts-key');

    expect(defaultProvider('typesafe').name).toBe('typesafe-jev');
    expect(defaultProvider('openrouter').name).toBe('openrouter-jev');
    expect(defaultProvider('auto').name).toBe('openrouter-jev');
  });

  it('checks credentials for the overridden provider mode', () => {
    vi.stubEnv('DECISION_PROVIDER', '');
    vi.stubEnv('OPENROUTER_API_KEY', 'or-key');
    vi.stubEnv('TYPESAFE_API_KEY', '');

    expect(hasConfiguredDecisionProvider('openrouter')).toBe(true);
    expect(hasConfiguredDecisionProvider('typesafe')).toBe(false);
    expect(hasConfiguredDecisionProvider('auto')).toBe(true);
  });
});
