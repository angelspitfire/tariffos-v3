import { classifyInvoiceBatch, type BatchPipelineResult } from '@tariffos/agent';
import {
  executeChunkedBatchPlan as executeChunkedBatchPlanImpl,
  type BatchChunkDoneContext,
  type BatchStepRunner,
  type ExecuteChunkedBatchParams,
} from '@tariffos/runtime';
import { getActiveLlmRuntimeConfig } from '../admin/llm-settings';
import { createPrismaPipelinePorts } from '../agent/prisma-ports';
import { resolvePipelineFlags } from '../flags/pipeline-flags';

export type { BatchChunkDoneContext, BatchStepRunner, ExecuteChunkedBatchParams };

/**
 * Thin `apps/web` wrapper over `@tariffos/runtime`'s `executeChunkedBatchPlan`
 * injecting local `@/lib/*` & `@tariffos/agent` adapters to preserve test mock seams.
 */
export async function executeChunkedBatchPlan(
  params: ExecuteChunkedBatchParams,
): Promise<BatchPipelineResult> {
  return executeChunkedBatchPlanImpl({
    ...params,
    deps: {
      getActiveLlmConfig: getActiveLlmRuntimeConfig,
      resolveFlags: ({ tenantId, countryCode }) =>
        resolvePipelineFlags({ tenant: { id: tenantId }, country: { code: countryCode } }),
      createPipelinePorts: createPrismaPipelinePorts,
      classifyBatch: classifyInvoiceBatch,
      ...params.deps,
    },
  });
}
