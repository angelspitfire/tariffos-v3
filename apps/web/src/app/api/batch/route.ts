import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import { dispatchBatchJob } from '@/lib/inngest/batch-dispatch';
import { parseJsonBatch, parseMultipartBatch } from '@/lib/inngest/batch-request-parser';
import { isCloudModeEnabled } from '@/lib/runtime-config';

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
  const payload = contentType.includes('multipart/form-data')
    ? await parseMultipartBatch(request)
    : await parseJsonBatch(request, { cloudMode, tenantId: cloudTenantId });
  if (payload instanceof Response) return payload;

  if (payload.items.length === 0) {
    return Response.json(
      { error: 'No se encontraron ítems clasificables en el lote.' },
      { status: 400 },
    );
  }

  const dispatched = await dispatchBatchJob({
    filingId: payload.filingId,
    tenantId: cloudTenantId,
    userId: cloudUserId,
    isSuperAdmin: cloudIsSuperAdmin,
    countryCode: payload.countryCode,
    deepMode: payload.deepMode,
    cloudMode,
    items: payload.items,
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
