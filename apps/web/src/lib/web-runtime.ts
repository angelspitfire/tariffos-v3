import {
  dispatchBatchJob,
  downloadBatchFileFromStorage,
  executeChunkedBatchPlan,
  executeCloudBatchInline,
  extractBatchItemsFromFile,
  inngest,
  runAuthorizedClassificationBatch,
  runAuthorizedClassificationLine,
  type BatchDocumentMetadata,
  type DispatchBatchJobDeps,
  type DispatchBatchJobInput,
  type DispatchBatchJobResult,
  type ExecuteChunkedBatchParams,
  type InlineBatchResult,
  type RunAuthorizedClassificationParams,
  type RunAuthorizedClassificationResult,
} from '@tariffos/runtime';
import {
  classifyInvoiceBatch,
  type AuthorizedClassificationDeps,
  type ExecuteAuthorizedClassificationParams,
  type ExecuteAuthorizedClassificationResult,
  type InvoiceItemInput,
} from '@tariffos/agent';
import { getBatchExecutionModeFlag } from './flags';
import { resolvePipelineFlags, toPipelinePortFlagOverrides } from './flags/pipeline-flags';

function createWebAuthorizedOverrides(
  overrides?: Partial<AuthorizedClassificationDeps>,
): Partial<AuthorizedClassificationDeps> {
  return {
    flags: {
      resolveFlags: async ({ tenantId, userId, countryCode }) => {
        const resolved = await resolvePipelineFlags({
          tenant: { id: tenantId },
          ...(userId ? { user: { id: userId } } : {}),
          country: { code: countryCode },
        });
        return {
          rgiDeepModeEnabled: resolved.rgiDeepModeEnabled,
          ...toPipelinePortFlagOverrides(resolved),
        };
      },
    },
    classifyBatch: classifyInvoiceBatch,
    ...overrides,
  };
}

export function runWebAuthorizedClassificationBatch(
  params: ExecuteAuthorizedClassificationParams,
  overrides?: Partial<AuthorizedClassificationDeps>,
): Promise<ExecuteAuthorizedClassificationResult> {
  return runAuthorizedClassificationBatch(params, createWebAuthorizedOverrides(overrides));
}

export function runWebAuthorizedClassificationLine(
  params: RunAuthorizedClassificationParams,
  overrides?: Partial<AuthorizedClassificationDeps>,
): Promise<RunAuthorizedClassificationResult> {
  return runAuthorizedClassificationLine(params, createWebAuthorizedOverrides(overrides));
}

export function executeWebChunkedBatchPlan(params: ExecuteChunkedBatchParams) {
  return executeChunkedBatchPlan({
    ...params,
    deps: {
      resolveFlags: ({ tenantId, countryCode }) =>
        resolvePipelineFlags({ tenant: { id: tenantId }, country: { code: countryCode } }),
      ...params.deps,
    },
  });
}

export function executeWebCloudBatchInline(params: {
  filingId: string;
  tenantId: string;
  countryCode: string;
  deepMode: boolean;
  items: readonly InvoiceItemInput[];
  fileName?: string;
  documentMeta?: BatchDocumentMetadata;
}): Promise<InlineBatchResult> {
  return executeCloudBatchInline({
    ...params,
    deps: {
      resolveFlags: ({ tenantId, countryCode }) =>
        resolvePipelineFlags({ tenant: { id: tenantId }, country: { code: countryCode } }),
    },
  });
}

export function dispatchWebBatchJob(
  input: DispatchBatchJobInput,
  deps?: DispatchBatchJobDeps,
): Promise<DispatchBatchJobResult> {
  return dispatchBatchJob(input, {
    getExecutionMode: ({ tenantId, userId, countryCode }) =>
      getBatchExecutionModeFlag({
        tenant: { id: tenantId },
        user: { id: userId },
        country: { code: countryCode },
      }),
    downloadFile: downloadBatchFileFromStorage,
    extractFile: extractBatchItemsFromFile,
    executeInline: executeWebCloudBatchInline,
    sendInngestEvent: (ev) => inngest.send(ev),
    ...deps,
  });
}
