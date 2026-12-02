import {
  resolveBatchExecutionMode,
  type BatchExecutionMode,
} from '../inngest/run-cloud-batch';
import {
  getDefaultLandingCountry,
  isCloudModeEnabled,
  isCountrySwitcherEnabled,
  isGoogleOAuthEnabled,
} from '../runtime-config';
import {
  createPortableFlag,
  evaluateFlagSafe,
  getFlagsDiscoveryData,
  isVercelFlagsConfigured,
  type FlagEntities,
} from './provider';
import {
  decisionProviderFlag,
  getDecisionProviderFlag,
  getWebSearchProviderFlag,
  isRgiDeepModeFlagEnabled,
  resolvePipelineFlags,
  rgiDeepModeEnabledFlag,
  toPipelinePortFlagOverrides,
  webSearchProviderFlag,
  type PipelinePortFlagOverrides,
  type ResolvedPipelineFlags,
} from './pipeline-flags';

export type BatchExecutionFlagValue = 'auto' | BatchExecutionMode;

function readBatchModeEnvFallback(): BatchExecutionFlagValue {
  const explicit = process.env.BATCH_EXECUTION_MODE?.trim().toLowerCase();
  if (explicit === 'inline' || explicit === 'inngest') return explicit;
  return 'auto';
}

export const defaultLandingCountryFlag = createPortableFlag<string>({
  key: 'default-landing-country',
  description: 'Country edition pinned to root "/" landing ("ve" or "global").',
  defaultValue: 've',
  options: [
    { label: 'Venezuela (VE pilot)', value: 've' },
    { label: 'Global (international)', value: 'global' },
  ],
  fallback: () => getDefaultLandingCountry(),
});

export const showCountrySwitcherFlag = createPortableFlag<boolean>({
  key: 'show-country-switcher',
  description: 'Show the country edition switcher and GeoIP banner on marketing pages.',
  defaultValue: false,
  options: [
    { label: 'Hidden', value: false },
    { label: 'Visible', value: true },
  ],
  fallback: () => isCountrySwitcherEnabled(),
});

export const googleOAuthEnabledFlag = createPortableFlag<boolean>({
  key: 'google-oauth-enabled',
  description: 'Enable Google OAuth sign-in button in Cloud mode.',
  defaultValue: true,
  options: [
    { label: 'Enabled', value: true },
    { label: 'Disabled', value: false },
  ],
  fallback: () => isGoogleOAuthEnabled(true),
});

export const batchExecutionModeFlag = createPortableFlag<BatchExecutionFlagValue>({
  key: 'batch-execution-mode',
  description: 'Controls whether cloud invoice batches run inline, via Inngest, or auto.',
  defaultValue: 'auto',
  options: [
    { label: 'Auto (env default)', value: 'auto' },
    { label: 'Inline (synchronous)', value: 'inline' },
    { label: 'Inngest (durable queue)', value: 'inngest' },
  ],
  fallback: () => readBatchModeEnvFallback(),
});

export const APP_FLAGS = {
  defaultLandingCountryFlag,
  showCountrySwitcherFlag,
  googleOAuthEnabledFlag,
  batchExecutionModeFlag,
  webSearchProviderFlag,
  decisionProviderFlag,
  rgiDeepModeEnabledFlag,
} as const;

export async function getDefaultLandingCountryFlag(): Promise<string> {
  const raw = await evaluateFlagSafe(defaultLandingCountryFlag, () => getDefaultLandingCountry());
  return raw.trim().toLowerCase() || 've';
}

export async function isCountrySwitcherFlagEnabled(): Promise<boolean> {
  return evaluateFlagSafe(showCountrySwitcherFlag, () => isCountrySwitcherEnabled());
}

export async function isGoogleOAuthFlagEnabled(
  isCloud = isCloudModeEnabled(),
): Promise<boolean> {
  if (!isCloud) return true;
  return evaluateFlagSafe(googleOAuthEnabledFlag, () => isGoogleOAuthEnabled(isCloud));
}

export async function getBatchExecutionModeFlag(
  entities?: FlagEntities,
): Promise<BatchExecutionMode> {
  const mode = await evaluateFlagSafe(
    batchExecutionModeFlag,
    () => readBatchModeEnvFallback(),
    entities,
  );
  if (mode === 'inngest' && process.env.NODE_ENV === 'production' && !process.env.INNGEST_EVENT_KEY?.trim()) {
    return 'inline';
  }
  if (mode === 'inline' || mode === 'inngest') return mode;
  return resolveBatchExecutionMode();
}

export {
  decisionProviderFlag,
  getDecisionProviderFlag,
  getFlagsDiscoveryData,
  getWebSearchProviderFlag,
  isRgiDeepModeFlagEnabled,
  isVercelFlagsConfigured,
  resolvePipelineFlags,
  rgiDeepModeEnabledFlag,
  toPipelinePortFlagOverrides,
  webSearchProviderFlag,
  type FlagEntities,
  type PipelinePortFlagOverrides,
  type ResolvedPipelineFlags,
};
