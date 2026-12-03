import { testLlmRuntimeConfig as testLlmRuntimeConfigCore } from '@tariffos/runtime';
import type { AdminLlmProvider } from '@tariffos/shared-types';
import { isCloudModeEnabled } from '../runtime-config';

export async function testLlmRuntimeConfig(input: {
  provider: AdminLlmProvider;
  model: string;
  baseUrl?: string;
}) {
  return testLlmRuntimeConfigCore(input, isCloudModeEnabled);
}
