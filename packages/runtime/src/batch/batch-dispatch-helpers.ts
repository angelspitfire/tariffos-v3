import { randomUUID } from 'node:crypto';
import { db } from '@tariffos/database';
import {
  mapBatchToA2UIEnvelope,
  type BatchPipelineResult,
  type InvoiceItemInput,
} from '@tariffos/agent';
import type { A2UIEnvelope, ClassificationLinePayload } from '@tariffos/shared-types';
import { classifyItemOffline } from '../offline-classifier.js';
import {
  BatchFileExtractionError,
  extractBatchItemsFromFile,
  type BatchDocumentMetadata,
} from './batch-file-extractor.js';
import { buildBatchSummary, type BatchSummary } from './batch-helpers.js';
import { MAX_BATCH_STORAGE_BYTES, downloadBatchFileFromStorage } from './batch-storage.js';
import { parseBatchTextToItems } from './batch-text-parser.js';

export interface OfflineBatchDispatchSuccess {
  ok: true;
  status: 200;
  filingId: string;
  queued: false;
  executionMode: 'offline';
  totalItems: number;
  fileName?: string;
  extractionMethod?: 'deterministic' | 'llm_vl';
  summary: BatchSummary;
  lines: ClassificationLinePayload[];
  envelope: A2UIEnvelope;
}

export function validateStoragePrefix(storageKey: string, tenantId: string): boolean {
  const clean = storageKey.trim();
  return Boolean(clean && !clean.includes('..') && clean.startsWith(`${tenantId}/`));
}

export function buildOfflineBatchResponse(params: {
  filingId: string;
  items: readonly InvoiceItemInput[];
  fileName?: string;
  extractionMethod?: 'deterministic' | 'llm_vl';
}): OfflineBatchDispatchSuccess {
  const lines = params.items.map((item) => classifyItemOffline(item));
  const summary = buildBatchSummary(lines);
  const pipelineResult: BatchPipelineResult = {
    lines,
    stats: {
      totalLines: lines.length,
      uniqueItems: params.items.length,
      blockedByPreGate: 0,
      tier0Hits: 0,
      tier1Hits: 0,
      tier2Hits: lines.length,
      webGroundingUsed: 0,
    },
  };
  return {
    ok: true,
    status: 200,
    filingId: params.filingId,
    queued: false,
    executionMode: 'offline',
    totalItems: params.items.length,
    fileName: params.fileName,
    extractionMethod: params.extractionMethod,
    summary,
    lines,
    envelope: mapBatchToA2UIEnvelope(pipelineResult, {
      id: params.filingId,
      title: params.fileName ?? (params.filingId.startsWith('batch-') ? 'Manifiesto de lote' : params.filingId),
    }),
  };
}

export async function resolveCloudBatchSource(params: {
  tenantId: string;
  items: InvoiceItemInput[];
  storageKey?: string;
  sourceText?: string;
  fileName?: string;
  extractionMethod?: 'deterministic' | 'llm_vl';
  documentMeta?: BatchDocumentMetadata;
  downloadFile?: typeof downloadBatchFileFromStorage;
  extractFile?: typeof extractBatchItemsFromFile;
}): Promise<
  | {
      ok: true;
      items: InvoiceItemInput[];
      fileName?: string;
      extractionMethod?: 'deterministic' | 'llm_vl';
      documentMeta?: BatchDocumentMetadata;
    }
  | { ok: false; status: number; error: string }
> {
  if (params.items.length > 0) {
    return {
      ok: true,
      items: params.items,
      fileName: params.fileName,
      extractionMethod: params.extractionMethod,
      documentMeta: params.documentMeta,
    };
  }
  if (params.storageKey) {
    try {
      const downloadFn = params.downloadFile ?? downloadBatchFileFromStorage;
      const extractFn = params.extractFile ?? extractBatchItemsFromFile;
      const file = await downloadFn(params.storageKey, params.tenantId, params.fileName);
      const extracted = await extractFn(file, { maxUploadBytes: MAX_BATCH_STORAGE_BYTES });
      return {
        ok: true,
        items: extracted.items,
        fileName: extracted.fileName,
        extractionMethod: extracted.extractionMethod,
        documentMeta: extracted.documentMeta,
      };
    } catch (err) {
      if (err instanceof BatchFileExtractionError) {
        return { ok: false, status: err.status, error: err.message };
      }
      return { ok: false, status: 400, error: 'No se pudo leer el archivo desde Storage.' };
    }
  }
  return {
    ok: true,
    items: params.sourceText ? parseBatchTextToItems(params.sourceText) : [],
    fileName: params.fileName,
    extractionMethod: params.extractionMethod,
    documentMeta: params.documentMeta,
  };
}

function isReferenceIdUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown; meta?: unknown };
  if (record.code !== 'P2002') return false;
  const text = `${String(record.message ?? '')} ${JSON.stringify(record.meta ?? {})}`;
  return text.includes('reference_id') || text.includes('filings_organization_id_reference_id_key');
}

export async function persistQueuedBatchFiling(params: {
  filingId: string;
  tenantId: string;
  userId?: string;
  fileName?: string;
  threadId?: string;
  eveSessionId?: string;
  totalItems: number;
}): Promise<void> {
  const { filingId, tenantId, userId, fileName, threadId, eveSessionId, totalItems } = params;
  const tenantDb = db.forTenant(tenantId);
  const hasMeta = Boolean(threadId || eveSessionId || fileName || totalItems > 0);
  const baseReferenceId = fileName ? `${fileName} · ${filingId.slice(-6)}` : filingId;
  const upsertWithRef = (referenceId: string) =>
    tenantDb.filing.upsert({
      where: { id: filingId },
      update: {},
      create: {
        id: filingId,
        tenantId,
        ...(userId ? { userId } : {}),
        referenceId,
        status: 'In progress',
        items: [],
        ...(hasMeta
          ? {
              transactionDetails: {
                ...(threadId ? { threadId } : {}),
                ...(eveSessionId ? { eveSessionId } : {}),
                ...(fileName ? { fileName } : {}),
                totalItems,
              },
            }
          : {}),
      },
    });
  try {
    await upsertWithRef(baseReferenceId);
  } catch (err) {
    if (!isReferenceIdUniqueViolation(err)) throw err;
    await upsertWithRef(`${baseReferenceId} · ${randomUUID().slice(0, 6)}`);
  }
  const sessionRepo = (tenantDb as {
    classificationSession?: { updateMany?: (args: { where: { id: string; tenantId: string }; data: { filingId: string } }) => Promise<unknown> };
  }).classificationSession;
  if (threadId && typeof sessionRepo?.updateMany === 'function') {
    await sessionRepo
      .updateMany({ where: { id: threadId, tenantId }, data: { filingId } })
      .catch(() => undefined);
  }
}
export async function markBatchFilingFailed(tenantId: string, filingId: string): Promise<void> {
  const tenantDb = db.forTenant(tenantId);
  if (typeof tenantDb.filing?.updateMany === 'function') {
    await tenantDb.filing
      .updateMany({ where: { id: filingId, tenantId }, data: { status: 'Failed' } })
      .catch(() => undefined);
  }
}
