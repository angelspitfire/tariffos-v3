import {
  defaultProvider,
  hasConfiguredDecisionProvider,
  listConfiguredLlmProviders,
  resolveEmbeddingDims,
  resolveEmbeddingModel,
} from '@tariffos/agent';
import type { AdminLlmSettingsPayload } from '@tariffos/shared-types';
import { ADMIN_LLM_PRESETS } from './llm-catalog.js';
import { getActiveLlmRuntimeConfig, getEnvLlmDefaults } from './llm-runtime-config.js';
import { readDecisionProviderEnvFallback } from './pipeline-flags-env.js';
import { isCloudModeEnabled } from './runtime-env.js';

export async function getAdminLlmSettingsPayload(
  isCloudFn: () => boolean = isCloudModeEnabled,
): Promise<AdminLlmSettingsPayload> {
  const active = await getActiveLlmRuntimeConfig(isCloudFn);
  const decisionMode = readDecisionProviderEnvFallback();
  const decisionConfigured = hasConfiguredDecisionProvider(decisionMode);
  return {
    active: {
      provider: active.provider,
      model: active.model,
      deepModel: active.deepModel,
      baseUrl: active.baseUrl,
      maxRpm: active.maxRpm,
      canRunLive: active.canRunLive,
    },
    source: active.source,
    updatedAt: active.updatedAt,
    providers: listConfiguredLlmProviders(),
    presets: ADMIN_LLM_PRESETS,
    envDefaults: getEnvLlmDefaults(),
    embeddingLock: {
      model: resolveEmbeddingModel(),
      dims: resolveEmbeddingDims(),
    },
    decisionProvider: {
      mode: decisionMode,
      activeName: decisionConfigured ? defaultProvider(decisionMode).name : null,
      configured: decisionConfigured,
      typesafeConfigured: Boolean(process.env.TYPESAFE_API_KEY?.trim()),
      openrouterConfigured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    },
  };
}
