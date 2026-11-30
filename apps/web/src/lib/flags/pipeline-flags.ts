import type { DecisionProviderMode, WebSearchProviderOverride } from '@tariffos/agent';
import { createPortableFlag, evaluateFlagSafe, type FlagEntities } from './provider';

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

function readWebSearchProviderEnvFallback(): WebSearchProviderOverride {
  const raw = process.env.WEB_SEARCH_PROVIDER?.trim().toLowerCase();
  if (!raw) return 'auto';
  return WEB_SEARCH_ALIASES[raw] ?? 'auto';
}

function readDecisionProviderEnvFallback(): DecisionProviderMode {
  const raw = process.env.DECISION_PROVIDER?.trim().toLowerCase();
  if (raw === 'typesafe' || raw === 'openrouter') return raw;
  return 'auto';
}

function readRgiDeepModeEnvFallback(): boolean {
  return process.env.RGI_DEEP_MODE_ENABLED?.trim().toLowerCase() !== 'false';
}

export const webSearchProviderFlag = createPortableFlag<WebSearchProviderOverride>({
  key: 'web-search-provider',
  description: 'Selects or disables external web grounding provider for tariff classification.',
  defaultValue: 'auto',
  options: [
    { label: 'Auto (env default)', value: 'auto' },
    { label: 'Off (disable web search)', value: 'off' },
    { label: 'Vercel Parallel Fast', value: 'parallel' },
    { label: 'Serper', value: 'serper' },
    { label: 'Context.dev', value: 'context' },
  ],
  fallback: () => readWebSearchProviderEnvFallback(),
});

export const decisionProviderFlag = createPortableFlag<DecisionProviderMode>({
  key: 'decision-provider',
  description: 'Selects System One decision provider (OpenRouter Jev vs TypeSafe).',
  defaultValue: 'auto',
  options: [
    { label: 'Auto (env default)', value: 'auto' },
    { label: 'OpenRouter Jev', value: 'openrouter' },
    { label: 'TypeSafe System One', value: 'typesafe' },
  ],
  fallback: () => readDecisionProviderEnvFallback(),
});

export const rgiDeepModeEnabledFlag = createPortableFlag<boolean>({
  key: 'rgi-deep-mode-enabled',
  description: 'Allows Tier 2 RGI deep reasoning mode for eligible tenants and requests.',
  defaultValue: true,
  options: [
    { label: 'Enabled', value: true },
    { label: 'Disabled (force standard)', value: false },
  ],
  fallback: () => readRgiDeepModeEnvFallback(),
});

export async function getWebSearchProviderFlag(
  entities?: FlagEntities,
): Promise<WebSearchProviderOverride> {
  return evaluateFlagSafe(
    webSearchProviderFlag,
    () => readWebSearchProviderEnvFallback(),
    entities,
  );
}

export async function getDecisionProviderFlag(
  entities?: FlagEntities,
): Promise<DecisionProviderMode> {
  return evaluateFlagSafe(
    decisionProviderFlag,
    () => readDecisionProviderEnvFallback(),
    entities,
  );
}

export async function isRgiDeepModeFlagEnabled(entities?: FlagEntities): Promise<boolean> {
  return evaluateFlagSafe(
    rgiDeepModeEnabledFlag,
    () => readRgiDeepModeEnvFallback(),
    entities,
  );
}

export interface ResolvedPipelineFlags {
  webSearchProvider: WebSearchProviderOverride;
  decisionProvider: DecisionProviderMode;
  rgiDeepModeEnabled: boolean;
}

export interface PipelinePortFlagOverrides {
  decisionProviderOverride?: DecisionProviderMode;
  webSearchProviderOverride?: WebSearchProviderOverride;
}

export async function resolvePipelineFlags(
  entities?: FlagEntities,
): Promise<ResolvedPipelineFlags> {
  const [webSearchProvider, decisionProvider, rgiDeepModeEnabled] = await Promise.all([
    getWebSearchProviderFlag(entities),
    getDecisionProviderFlag(entities),
    isRgiDeepModeFlagEnabled(entities),
  ]);
  return { webSearchProvider, decisionProvider, rgiDeepModeEnabled };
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
