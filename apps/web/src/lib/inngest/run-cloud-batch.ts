import { classifyInvoiceBatch, type InvoiceItemInput } from '@tariffos/agent';
import {
  executeCloudBatchInline as executeCloudBatchInlineImpl,
  resolveBatchExecutionMode,
  type BatchDocumentMetadata,
  type BatchExecutionMode,
  type InlineBatchResult,
} from '@tariffos/runtime';
import { getActiveLlmRuntimeConfig } from '../admin/llm-settings';
import { createPrismaPipelinePorts } from '../agent/prisma-ports';
import { resolvePipelineFlags } from '../flags/pipeline-flags';
import { persistFilingLinesAndUsage } from './persist-filing';

export { resolveBatchExecutionMode, type BatchExecutionMode, type InlineBatchResult };

/** Runs full cloud batch classification inline and persists results into Supabase Filing tables. */
export async function executeCloudBatchInline(params: {
  filingId: string;
  tenantId: string;
  countryCode: string;
  deepMode: boolean;
  items: readonly InvoiceItemInput[];
  fileName?: string;
  documentMeta?: BatchDocumentMetadata;
}): Promise<InlineBatchResult> {
  return executeCloudBatchInlineImpl({
    ...params,
    deps: {
      getActiveLlmConfig: getActiveLlmRuntimeConfig,
      resolveFlags: ({ tenantId, countryCode }) =>
        resolvePipelineFlags({ tenant: { id: tenantId }, country: { code: countryCode } }),
      createPipelinePorts: createPrismaPipelinePorts,
      classifyBatch: classifyInvoiceBatch,
      persistLinesAndUsage: persistFilingLinesAndUsage,
    },
  });
}
