import { SUPPORTED_LIVE_COUNTRIES, isSupportedLiveCountry } from '@tariffos/agent';
import { checkTenantQuota, formatQuotaErrorResponse } from '@tariffos/runtime';
import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import {
  extractMultipartBatchPayload,
  parseJsonBatch,
  parseMultipartBatchMeta,
  type ParsedBatchPayload,
} from '@/lib/inngest/batch-request-parser';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { dispatchWebBatchJob } from '@/lib/web-runtime';

export async function POST(request: Request): Promise<Response> {
  const cloudMode = isCloudModeEnabled();
  let cloudTenantId = 'offline-tenant';
  let cloudUserId = 'offline-user';
  let cloudIsSuperAdmin = false;

  if (cloudMode) {
    const auth = await resolveCloudTenantContext();
    if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
    cloudTenantId = auth.context.tenantId;
    cloudUserId = auth.context.userId;
    cloudIsSuperAdmin = Boolean(auth.context.isSuperAdmin);
  }

  const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
  const isMultipart = contentType.includes('multipart/form-data');

  let payload: ParsedBatchPayload;
  let preQuotaCount = 1;
  let quotaPrechecked = false;

  if (isMultipart) {
    const meta = await parseMultipartBatchMeta(request);
    if (meta instanceof Response) return meta;

    if (cloudMode) {
      if (!isSupportedLiveCountry(meta.countryCode)) {
        return Response.json(
          {
            error: `La jurisdicción ${meta.countryCode} aún no tiene arancel cargado en modo Cloud. Disponible actualmente: ${SUPPORTED_LIVE_COUNTRIES.join(', ')}.`,
            countryCode: meta.countryCode,
            supportedCountries: [...SUPPORTED_LIVE_COUNTRIES],
          },
          { status: 422 },
        );
      }
      const quota = await checkTenantQuota(cloudTenantId, {
        requestedCount: 1,
        isBatch: true,
        ...(cloudIsSuperAdmin ? { isSuperAdmin: true } : {}),
      });
      if (!quota.allowed) {
        const formatted = formatQuotaErrorResponse(quota.reason, { isBatch: true });
        return Response.json(
          { error: formatted.error, reason: formatted.reason },
          { status: formatted.status },
        );
      }
      quotaPrechecked = true;
    }

    const extracted = await extractMultipartBatchPayload(meta);
    if (extracted instanceof Response) return extracted;
    payload = extracted;
  } else {
    const jsonPayload = await parseJsonBatch(request, { cloudMode, tenantId: cloudTenantId });
    if (jsonPayload instanceof Response) return jsonPayload;
    payload = jsonPayload;
    preQuotaCount = Math.max(1, payload.items.length || 1);
  }

  const hasDeferredStorage = Boolean(payload.storageKey && payload.deferExtraction);
  if (payload.items.length === 0 && !payload.storageKey) {
    return Response.json(
      { error: 'No se encontraron ítems clasificables en el lote.' },
      { status: 400 },
    );
  }

  if (cloudMode && !quotaPrechecked) {
    if (!isSupportedLiveCountry(payload.countryCode)) {
      return Response.json(
        {
          error: `La jurisdicción ${payload.countryCode} aún no tiene arancel cargado en modo Cloud. Disponible actualmente: ${SUPPORTED_LIVE_COUNTRIES.join(', ')}.`,
          countryCode: payload.countryCode,
          supportedCountries: [...SUPPORTED_LIVE_COUNTRIES],
        },
        { status: 422 },
      );
    }
    const quota = await checkTenantQuota(cloudTenantId, {
      requestedCount: preQuotaCount,
      isBatch: true,
      ...(cloudIsSuperAdmin ? { isSuperAdmin: true } : {}),
    });
    if (!quota.allowed) {
      const formatted = formatQuotaErrorResponse(quota.reason, { isBatch: true });
      return Response.json(
        { error: formatted.error, reason: formatted.reason },
        { status: formatted.status },
      );
    }
    quotaPrechecked = true;
  }

  const skipInitialQuotaCheck = quotaPrechecked && payload.items.length <= preQuotaCount;
  const dispatched = await dispatchWebBatchJob({
    filingId: payload.filingId,
    tenantId: cloudTenantId,
    userId: cloudUserId,
    isSuperAdmin: cloudIsSuperAdmin,
    countryCode: payload.countryCode,
    deepMode: payload.deepMode,
    cloudMode,
    items: payload.items,
    storageKey: payload.storageKey,
    deferExtraction: hasDeferredStorage,
    skipInitialQuotaCheck,
    fileName: payload.fileName,
    extractionMethod: payload.extractionMethod,
    documentMeta: payload.documentMeta,
  });

  if (!dispatched.ok) {
    return Response.json(
      {
        error: dispatched.error,
        ...(dispatched.reason ? { reason: dispatched.reason } : {}),
        ...(dispatched.countryCode ? { countryCode: dispatched.countryCode } : {}),
        ...(dispatched.supportedCountries ? { supportedCountries: dispatched.supportedCountries } : {}),
      },
      { status: dispatched.status },
    );
  }

  return Response.json(
    {
      filingId: dispatched.filingId,
      queued: dispatched.queued,
      ...(dispatched.executionMode !== 'offline' ? { executionMode: dispatched.executionMode } : {}),
      totalItems: dispatched.totalItems,
      fileName: dispatched.fileName,
      ...(dispatched.extractionMethod ? { extractionMethod: dispatched.extractionMethod } : {}),
      ...(dispatched.summary ? { summary: dispatched.summary } : {}),
      ...(dispatched.lines ? { lines: dispatched.lines } : {}),
      ...(dispatched.envelope ? { envelope: dispatched.envelope } : {}),
    },
    { status: dispatched.status },
  );
}
