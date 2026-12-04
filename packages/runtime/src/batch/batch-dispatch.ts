import { randomUUID } from 'node:crypto';
import { SUPPORTED_LIVE_COUNTRIES, isSupportedLiveCountry } from '@tariffos/agent';
import { db } from '@tariffos/database';
import { resolveBatchExecutionMode } from '../pipeline-flags-env.js';
import { checkTenantQuota, formatQuotaErrorResponse, isSuperAdminUser } from '../tenant-auth.js';
import {
  buildOfflineBatchResponse,
  markBatchFilingFailed,
  persistQueuedBatchFiling,
  resolveCloudBatchSource,
  validateStoragePrefix,
} from './batch-dispatch-helpers.js';
import type {
  DispatchBatchJobDeps,
  DispatchBatchJobInput,
  DispatchBatchJobResult,
} from './batch-dispatch-types.js';
import { parseBatchTextToItems } from './batch-text-parser.js';
import { inngest } from './inngest-client.js';
import { executeCloudBatchInline } from './run-cloud-batch.js';

export type { DispatchBatchJobDeps, DispatchBatchJobInput, DispatchBatchJobResult };

/** Unified server dispatch seam for `POST /api/batch` and Eve's `enqueue_invoice_batch` tool. */
export async function dispatchBatchJob(
  input: DispatchBatchJobInput,
  deps?: DispatchBatchJobDeps,
): Promise<DispatchBatchJobResult> {
  const filingId = input.filingId ?? `batch-${Date.now()}-${randomUUID().slice(0, 8)}`;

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

  const executionMode = deps?.getExecutionMode
    ? await deps.getExecutionMode({ tenantId: input.tenantId, userId: input.userId ?? input.tenantId, countryCode: input.countryCode })
    : resolveBatchExecutionMode();
  const canDeferStorage =
    executionMode === 'inngest' && Boolean(input.deferExtraction) && Boolean(input.storageKey) && (input.items?.length ?? 0) === 0;

  const checkSuperAdmin = deps?.isSuperAdmin ?? isSuperAdminUser;
  const bypassQuota =
    Boolean(input.isSuperAdmin) ||
    (input.userId ? await checkSuperAdmin({ userId: input.userId }) : false);

  const initialRequested = Math.max(1, (input.items?.length ?? 0) || (input.estimatedItems ?? 0) || 1);
  if (!input.skipInitialQuotaCheck) {
    const preQuota = await (deps?.checkQuota ?? checkTenantQuota)(input.tenantId, {
      requestedCount: initialRequested,
      isBatch: true,
      ...(bypassQuota ? { isSuperAdmin: true } : {}),
    });
    if (!preQuota.allowed) {
      const formatted = formatQuotaErrorResponse(preQuota.reason, { isBatch: true });
      return { ok: false, status: formatted.status, error: formatted.error, reason: formatted.reason };
    }
  }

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
      downloadFile: deps?.downloadFile,
      extractFile: deps?.extractFile,
    });
    if (!source.ok) return source;
    resolvedItems = source.items;
    fileName = source.fileName;
    extractionMethod = source.extractionMethod;
    documentMeta = source.documentMeta;
    if (resolvedItems.length === 0) {
      return { ok: false, status: 400, error: 'No se encontraron ítems clasificables en el lote.' };
    }
    if (resolvedItems.length > initialRequested) {
      const realQuota = await (deps?.checkQuota ?? checkTenantQuota)(input.tenantId, {
        requestedCount: resolvedItems.length,
        isBatch: true,
        ...(bypassQuota ? { isSuperAdmin: true } : {}),
      });
      if (!realQuota.allowed) {
        const formatted = formatQuotaErrorResponse(realQuota.reason, { isBatch: true });
        return { ok: false, status: formatted.status, error: formatted.error, reason: formatted.reason };
      }
    }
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
    return { ok: false, status: 500, error: err instanceof Error ? err.message : 'No se pudo registrar el expediente del lote.' };
  }

  if (executionMode === 'inline') {
    try {
      const runInline = deps?.executeInline ?? executeCloudBatchInline;
      const result = await runInline({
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
    const sendEvent = deps?.sendInngestEvent ?? ((ev) => inngest.send(ev));
    await sendEvent({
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
