import { mapBatchToA2UIEnvelope, type InvoiceItemInput } from '@tariffos/agent';
import type { A2UIEnvelope, ClassificationLinePayload } from '@tariffos/shared-types';
import {
  resolveBatchExecutionMode,
  type BatchExecutionMode,
} from '../pipeline-flags-env.js';
import { executeChunkedBatchPlan, type ExecuteChunkedBatchDeps } from './batch-executor.js';
import type { BatchDocumentMetadata } from './batch-file-extractor.js';
import { buildBatchSummary, type BatchSummary } from './batch-helpers.js';
import { persistFilingLinesAndUsage } from './persist-filing.js';

export { resolveBatchExecutionMode, type BatchExecutionMode };

export interface InlineBatchResult {
  lines: ClassificationLinePayload[];
  summary: BatchSummary;
  envelope: A2UIEnvelope;
}

export interface ExecuteCloudBatchInlineDeps extends ExecuteChunkedBatchDeps {
  persistLinesAndUsage?: typeof persistFilingLinesAndUsage;
}

/** Runs full cloud batch classification inline and persists results into Supabase Filing tables. */
export async function executeCloudBatchInline(params: {
  filingId: string;
  tenantId: string;
  countryCode: string;
  deepMode: boolean;
  items: readonly InvoiceItemInput[];
  fileName?: string;
  documentMeta?: BatchDocumentMetadata;
  deps?: ExecuteCloudBatchInlineDeps;
}): Promise<InlineBatchResult> {
  const pipelineResult = await executeChunkedBatchPlan({
    items: params.items,
    tenantId: params.tenantId,
    countryCode: params.countryCode,
    deepMode: params.deepMode,
    deps: params.deps,
  });

  const persistFn = params.deps?.persistLinesAndUsage ?? persistFilingLinesAndUsage;
  await persistFn({
    filingId: params.filingId,
    tenantId: params.tenantId,
    lines: pipelineResult.lines,
  });

  return {
    lines: pipelineResult.lines,
    summary: buildBatchSummary(pipelineResult.lines),
    envelope: mapBatchToA2UIEnvelope(pipelineResult, {
      id: params.filingId,
      title: params.fileName ? `Lote: ${params.fileName}` : 'Manifiesto de Clasificación en Lote',
      documentReference: params.documentMeta?.documentReference ?? params.fileName ?? params.filingId,
      ...(params.documentMeta?.shipper ? { shipper: params.documentMeta.shipper } : {}),
      ...(params.documentMeta?.consignee ? { consignee: params.documentMeta.consignee } : {}),
      ...(params.documentMeta?.incoterm ? { routeOrIncoterm: params.documentMeta.incoterm } : {}),
    }),
  };
}
