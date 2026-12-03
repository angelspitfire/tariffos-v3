import type { DecisionProviderMode, WebSearchProviderOverride } from '@tariffos/agent';

const WEB_SEARCH_ALIASES: Record<string, WebSearchProviderOverride> = {
  auto: 'auto',
  off: 'off',
  none: 'off',
  false: 'off',
  parallel: 'parallel',
  'parallel-fast': 'parallel',
  'vercel-parallel': 'parallel',
  serper: 'serper',
  context: 'context',
  'context.dev': 'context',
  contextdev: 'context',
};

export interface ResolvedPipelineFlags {
  webSearchProvider: WebSearchProviderOverride;
  decisionProvider: DecisionProviderMode;
  rgiDeepModeEnabled: boolean;
}

export interface PipelinePortFlagOverrides {
  decisionProviderOverride?: DecisionProviderMode;
  webSearchProviderOverride?: WebSearchProviderOverride;
}

export type BatchExecutionMode = 'inline' | 'inngest';

export function readWebSearchProviderEnvFallback(): WebSearchProviderOverride {
  const raw = process.env.WEB_SEARCH_PROVIDER?.trim().toLowerCase();
  if (!raw) return 'auto';
  return WEB_SEARCH_ALIASES[raw] ?? 'auto';
}

export function readDecisionProviderEnvFallback(): DecisionProviderMode {
  const raw = process.env.DECISION_PROVIDER?.trim().toLowerCase();
  if (raw === 'typesafe' || raw === 'openrouter') return raw;
  return 'auto';
}

export function readRgiDeepModeEnvFallback(): boolean {
  return process.env.RGI_DEEP_MODE_ENABLED?.trim().toLowerCase() !== 'false';
}

export async function resolveEnvPipelineFlags(): Promise<ResolvedPipelineFlags> {
  return {
    webSearchProvider: readWebSearchProviderEnvFallback(),
    decisionProvider: readDecisionProviderEnvFallback(),
    rgiDeepModeEnabled: readRgiDeepModeEnvFallback(),
  };
}

export function toPipelinePortFlagOverrides(
  flags: ResolvedPipelineFlags,
): PipelinePortFlagOverrides | undefined {
  const overrides: PipelinePortFlagOverrides = {};
  if (flags.decisionProvider !== 'auto') {
    overrides.decisionProviderOverride = flags.decisionProvider;
  }
  if (flags.webSearchProvider !== 'auto') {
    overrides.webSearchProviderOverride = flags.webSearchProvider;
  }
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

/**
 * Selects inline execution by default in local dev so invoices run end-to-end
 * without launching an external Inngest dev server.
 */
export function resolveBatchExecutionMode(): BatchExecutionMode {
  const explicit = process.env.BATCH_EXECUTION_MODE?.trim().toLowerCase();
  if (explicit === 'inline') return 'inline';
  if (explicit === 'inngest') return 'inngest';

  if (process.env.INNGEST_DEV === '1' || process.env.INNGEST_DEV === 'true') {
    return 'inngest';
  }
  if (process.env.NODE_ENV === 'production' && Boolean(process.env.INNGEST_EVENT_KEY?.trim())) {
    return 'inngest';
  }
  return 'inline';
}
