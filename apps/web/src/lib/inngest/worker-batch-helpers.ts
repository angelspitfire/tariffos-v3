import type { InvoiceItemInput } from '@tariffos/agent';
import { db } from '@tariffos/database';
import { checkTenantQuota, formatQuotaErrorResponse } from '../agent/cloud-session';
import {
  extractBatchItemsFromFile,
  type BatchDocumentMetadata,
} from './batch-file-extractor';
import { parseBatchTextToItems } from './batch-helpers';
import { MAX_BATCH_STORAGE_BYTES, downloadBatchFileFromStorage } from './batch-storage';

export interface ClassifyBatchEventData {
  filingId: string;
  tenantId: string;
  countryCode: string;
  deepMode: boolean;
  isSuperAdmin?: boolean;
  items?: InvoiceItemInput[];
  sourceText?: string;
  storageKey?: string;
  fileName?: string;
  extractionMethod?: 'deterministic' | 'llm_vl';
  documentMeta?: BatchDocumentMetadata;
}

export interface ResolvedWorkerBatch {
  items: InvoiceItemInput[];
  fileName?: string;
  documentMeta?: BatchDocumentMetadata;
}

/** Resolves worker batch items from pre-parsed items, Supabase Storage key, or raw text. */
export async function resolveBatchItemsForWorker(
  data: ClassifyBatchEventData,
  options?: { runWindowStep?: <T>(stepId: string, fn: () => Promise<T>) => Promise<T> },
): Promise<ResolvedWorkerBatch> {
  if (data.items && data.items.length > 0) {
    return { items: data.items, fileName: data.fileName, documentMeta: data.documentMeta };
  }
  if (data.storageKey) {
    const file = await downloadBatchFileFromStorage(data.storageKey, data.tenantId, data.fileName);
    const extracted = await extractBatchItemsFromFile(file, {
      maxUploadBytes: MAX_BATCH_STORAGE_BYTES,
      ...(options?.runWindowStep ? { runWindowStep: options.runWindowStep } : {}),
    });
    return {
      items: extracted.items,
      fileName: data.fileName ?? extracted.fileName,
      documentMeta: data.documentMeta ?? extracted.documentMeta,
    };
  }
  return {
    items: data.sourceText ? parseBatchTextToItems(data.sourceText) : [],
    fileName: data.fileName,
    documentMeta: data.documentMeta,
  };
}

/** Re-validates real tenant quota after deferred storageKey extraction reveals the true row count. */
export async function verifyDeferredWorkerQuota(
  data: ClassifyBatchEventData & { itemCount: number },
): Promise<{ allowed: boolean; error?: string }> {
  if (!data.storageKey || data.isSuperAdmin || data.itemCount <= 1) {
    return { allowed: true };
  }
  const quota = await checkTenantQuota(data.tenantId, {
    requestedCount: data.itemCount,
    isBatch: true,
  });
  if (quota.allowed) return { allowed: true };
  return { allowed: false, error: formatQuotaErrorResponse(quota.reason, { isBatch: true }).error };
}

export async function markWorkerFilingFailed(tenantId: string, filingId: string): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  await db.forTenant(tenantId).filing.updateMany({
    where: { id: filingId, tenantId },
    data: { status: 'Failed' },
  });
}
