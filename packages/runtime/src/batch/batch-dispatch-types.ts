import type { InvoiceItemInput } from '@tariffos/agent';
import type { A2UIEnvelope, ClassificationLinePayload } from '@tariffos/shared-types';
import type { BatchExecutionMode } from '../pipeline-flags-env.js';
import type { isSuperAdminUser, checkTenantQuota } from '../tenant-auth.js';
import type { OfflineBatchDispatchSuccess } from './batch-dispatch-helpers.js';
import type { BatchDocumentMetadata, extractBatchItemsFromFile } from './batch-file-extractor.js';
import type { BatchSummary } from './batch-helpers.js';
import type { downloadBatchFileFromStorage } from './batch-storage.js';
import type { executeCloudBatchInline } from './run-cloud-batch.js';

export interface DispatchBatchJobInput {
  filingId?: string;
  tenantId: string;
  userId?: string;
  isSuperAdmin?: boolean;
  countryCode: string;
  deepMode: boolean;
  cloudMode: boolean;
  items?: InvoiceItemInput[];
  storageKey?: string;
  sourceText?: string;
  fileName?: string;
  extractionMethod?: 'deterministic' | 'llm_vl';
  documentMeta?: BatchDocumentMetadata;
  threadId?: string;
  eveSessionId?: string;
  estimatedItems?: number;
  deferExtraction?: boolean;
  skipInitialQuotaCheck?: boolean;
}

export type DispatchBatchJobResult =
  | OfflineBatchDispatchSuccess
  | {
      ok: true;
      status: 200 | 202;
      filingId: string;
      queued: boolean;
      executionMode: 'inline' | 'inngest';
      totalItems: number;
      fileName?: string;
      extractionMethod?: 'deterministic' | 'llm_vl';
      summary?: BatchSummary;
      lines?: ClassificationLinePayload[];
      envelope?: A2UIEnvelope;
    }
  | {
      ok: false;
      status: number;
      error: string;
      reason?: string;
      countryCode?: string;
      supportedCountries?: string[];
    };

export interface DispatchBatchJobDeps {
  getExecutionMode?: (params: { tenantId: string; userId: string; countryCode: string }) => Promise<BatchExecutionMode>;
  isSuperAdmin?: typeof isSuperAdminUser;
  checkQuota?: typeof checkTenantQuota;
  downloadFile?: typeof downloadBatchFileFromStorage;
  extractFile?: typeof extractBatchItemsFromFile;
  executeInline?: typeof executeCloudBatchInline;
  sendInngestEvent?: (event: { id: string; name: 'filing/batch.requested'; data: Record<string, unknown> }) => Promise<unknown>;
}
