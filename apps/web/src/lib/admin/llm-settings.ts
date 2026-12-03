import {
  getActiveLlmRuntimeConfig as getActiveCore,
  getAdminLlmSettingsPayload as getPayloadCore,
  getEnvLlmDefaults,
  invalidateLlmRuntimeConfigCache,
  resetLlmRuntimeConfig as resetCore,
  saveLlmRuntimeConfig as saveCore,
  toRgiLlmRuntimeOverride,
  type ActiveLlmRuntimeConfig,
} from '@tariffos/runtime';
import type { LlmRuntimeConfig } from '@tariffos/shared-types';
import { isCloudModeEnabled } from '../runtime-config';

export { testLlmRuntimeConfig } from './llm-probe';
export {
  getEnvLlmDefaults,
  invalidateLlmRuntimeConfigCache,
  toRgiLlmRuntimeOverride,
  type ActiveLlmRuntimeConfig,
};

export async function getActiveLlmRuntimeConfig(): Promise<ActiveLlmRuntimeConfig> {
  return getActiveCore(isCloudModeEnabled);
}

export async function getAdminLlmSettingsPayload() {
  return getPayloadCore(isCloudModeEnabled);
}

export async function saveLlmRuntimeConfig(input: LlmRuntimeConfig) {
  return saveCore(input, isCloudModeEnabled);
}

export async function resetLlmRuntimeConfig() {
  return resetCore(isCloudModeEnabled);
}
