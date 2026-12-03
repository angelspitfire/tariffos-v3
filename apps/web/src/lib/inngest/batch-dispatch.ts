import {
  dispatchBatchJob as dispatchBatchJobImpl,
  type DispatchBatchJobInput,
  type DispatchBatchJobResult,
} from '@tariffos/runtime';
import { isSuperAdminUser } from '../admin/super-admin';
import { checkTenantQuota } from '../agent/cloud-session';
import { getBatchExecutionModeFlag } from '../flags';
import { extractBatchItemsFromFile } from './batch-file-extractor';
import { downloadBatchFileFromStorage } from './batch-storage';
import { inngest } from './client';
import { executeCloudBatchInline } from './run-cloud-batch';

export type { DispatchBatchJobInput, DispatchBatchJobResult };

/** Unified server dispatch seam for `POST /api/batch` and Eve's `enqueue_invoice_batch` tool. */
export async function dispatchBatchJob(input: DispatchBatchJobInput): Promise<DispatchBatchJobResult> {
  return dispatchBatchJobImpl(input, {
    getExecutionMode: ({ tenantId, userId, countryCode }) =>
      getBatchExecutionModeFlag({
        tenant: { id: tenantId },
        user: { id: userId },
        country: { code: countryCode },
      }),
    isSuperAdmin: isSuperAdminUser,
    checkQuota: checkTenantQuota,
    downloadFile: downloadBatchFileFromStorage,
    extractFile: extractBatchItemsFromFile,
    executeInline: executeCloudBatchInline,
    sendInngestEvent: (ev) => inngest.send(ev),
  });
}
