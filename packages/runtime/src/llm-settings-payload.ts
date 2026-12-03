import {
  listConfiguredLlmProviders,
  resolveEmbeddingDims,
  resolveEmbeddingModel,
} from '@tariffos/agent';
import type { AdminLlmSettingsPayload } from '@tariffos/shared-types';
import { ADMIN_LLM_PRESETS } from './llm-catalog.js';
import { getActiveLlmRuntimeConfig, getEnvLlmDefaults } from './llm-runtime-config.js';
import { isCloudModeEnabled } from './runtime-env.js';

export async function getAdminLlmSettingsPayload(
  isCloudFn: () => boolean = isCloudModeEnabled,
): Promise<AdminLlmSettingsPayload> {
  const active = await getActiveLlmRuntimeConfig(isCloudFn);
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
  };
}
