import { SUPPORTED_LIVE_COUNTRIES, isSupportedLiveCountry, type InvoiceItemInput } from '@tariffos/agent';
import { db } from '@tariffos/database';
import type { A2UIEnvelope, ClassificationLinePayload } from '@tariffos/shared-types';
import { isSuperAdminUser } from '../admin/super-admin';
import { checkTenantQuota, formatQuotaErrorResponse } from '../agent/cloud-session';
import { getBatchExecutionModeFlag } from '../flags';
import {
  buildOfflineBatchResponse,
  markBatchFilingFailed,
  persistQueuedBatchFiling,
  resolveCloudBatchSource,
  type OfflineBatchDispatchSuccess,
} from './batch-dispatch-helpers';
import type { BatchDocumentMetadata } from './batch-file-extractor';
import { parseBatchTextToItems, type BatchSummary } from './batch-helpers';
import { inngest } from './client';
import { executeCloudBatchInline } from './run-cloud-batch';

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

function validateStoragePrefix(storageKey: string, tenantId: string): boolean {
  const clean = storageKey.trim();
  return Boolean(clean && !clean.includes('..') && clean.startsWith(`${tenantId}/`));
}

/** Unified server dispatch seam for `POST /api/batch` and Eve's `enqueue_invoice_batch` tool. */
export async function dispatchBatchJob(input: DispatchBatchJobInput): Promise<DispatchBatchJobResult> {
  const filingId = input.filingId ?? `batch-${Date.now()}`;

  if (!input.cloudMode) {
    const items =
      input.items && input.items.length > 0
        ? input.items
        : input.sourceText
          ? parseBatchTextToItems(input.sourceText)
          : [];
    if (items.length === 0) {
      return { ok: false, status: 400, error: 'No se encontraron ítems clasificables en el lote.' };
    }
    return buildOfflineBatchResponse({ filingId, items, fileName: input.fileName, extractionMethod: input.extractionMethod });
  }

  if (!isSupportedLiveCountry(input.countryCode)) {
    return {
      ok: false,
      status: 422,
      error: `La jurisdicción ${input.countryCode} aún no tiene arancel cargado en modo Cloud. Disponible actualmente: ${SUPPORTED_LIVE_COUNTRIES.join(', ')}.`,
      countryCode: input.countryCode,
      supportedCountries: [...SUPPORTED_LIVE_COUNTRIES],
    };
  }

  if (input.storageKey && !validateStoragePrefix(input.storageKey, input.tenantId)) {
    return { ok: false, status: 403, error: 'Referencia de archivo inválida o no autorizada.' };
  }

  const executionMode = await getBatchExecutionModeFlag({
    tenant: { id: input.tenantId },
    user: { id: input.userId ?? input.tenantId },
    country: { code: input.countryCode },
  });
  const canDeferStorage =
    executionMode === 'inngest' && Boolean(input.deferExtraction) && Boolean(input.storageKey) && (input.items?.length ?? 0) === 0;

  let resolvedItems = input.items ?? [];
  let fileName = input.fileName;
  let extractionMethod = input.extractionMethod;
  let documentMeta = input.documentMeta;

  if (!canDeferStorage) {
    const source = await resolveCloudBatchSource({
      tenantId: input.tenantId,
      items: resolvedItems,
      storageKey: input.storageKey,
      sourceText: input.sourceText,
      fileName,
      extractionMethod,
      documentMeta,
    });
    if (!source.ok) return source;
    resolvedItems = source.items;
    fileName = source.fileName;
    extractionMethod = source.extractionMethod;
    documentMeta = source.documentMeta;
    if (resolvedItems.length === 0) {
      return { ok: false, status: 400, error: 'No se encontraron ítems clasificables en el lote.' };
    }
  }

  const bypassQuota =
    Boolean(input.isSuperAdmin) ||
    (input.userId ? await isSuperAdminUser({ userId: input.userId }) : false);
  const quotaCount = canDeferStorage ? Math.max(1, input.estimatedItems ?? 1) : resolvedItems.length;
  const quota = await checkTenantQuota(input.tenantId, {
    requestedCount: quotaCount,
    isBatch: true,
    ...(bypassQuota ? { isSuperAdmin: true } : {}),
  });
  if (!quota.allowed) {
    const formatted = formatQuotaErrorResponse(quota.reason, { isBatch: true });
    return { ok: false, status: formatted.status, error: formatted.error, reason: formatted.reason };
  }

  const systemDb = db.forSystem();
  if (input.filingId && typeof systemDb.filing.findUnique === 'function') {
    const existing = await systemDb.filing.findUnique({ where: { id: filingId }, select: { tenantId: true } });
    if (existing && existing.tenantId !== input.tenantId) {
      return { ok: false, status: 403, error: 'Forbidden filing reference' };
    }
  }

  const totalItems = resolvedItems.length > 0 ? resolvedItems.length : Math.max(0, input.estimatedItems ?? 0);
  try {
    await persistQueuedBatchFiling({
      filingId,
      tenantId: input.tenantId,
      userId: input.userId,
      fileName,
      threadId: input.threadId,
      eveSessionId: input.eveSessionId,
      totalItems,
    });
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error: err instanceof Error ? err.message : 'No se pudo registrar el expediente del lote.',
    };
  }

  if (executionMode === 'inline') {
    try {
      const result = await executeCloudBatchInline({
        filingId,
        tenantId: input.tenantId,
        countryCode: input.countryCode,
        deepMode: input.deepMode,
        items: resolvedItems,
        fileName,
        documentMeta,
      });
      return {
        ok: true,
        status: 200,
        filingId,
        queued: false,
        executionMode: 'inline',
        totalItems: resolvedItems.length,
        fileName,
        extractionMethod,
        summary: result.summary,
        lines: result.lines,
        envelope: result.envelope,
      };
    } catch (err) {
      await markBatchFilingFailed(input.tenantId, filingId);
      return { ok: false, status: 502, error: err instanceof Error ? err.message : 'Error al clasificar lote.' };
    }
  }

  try {
    await inngest.send({
      id: `filing-batch-${filingId}`,
      name: 'filing/batch.requested',
      data: {
        filingId,
        tenantId: input.tenantId,
        countryCode: input.countryCode,
        deepMode: input.deepMode,
        ...(bypassQuota ? { isSuperAdmin: true } : {}),
        ...(resolvedItems.length > 0 ? { items: resolvedItems } : {}),
        ...(canDeferStorage && input.storageKey ? { storageKey: input.storageKey } : {}),
        ...(fileName ? { fileName } : {}),
        ...(extractionMethod ? { extractionMethod } : {}),
        ...(documentMeta ? { documentMeta } : {}),
      },
    });
  } catch (err) {
    await markBatchFilingFailed(input.tenantId, filingId);
    return { ok: false, status: 502, error: err instanceof Error ? err.message : 'No se pudo encolar el lote.' };
  }

  return { ok: true, status: 202, filingId, queued: true, executionMode: 'inngest', totalItems, fileName };
}
