import {
  LegalDocumentStatusSchema,
  LegalDocumentUploadInputSchema,
} from '@tariffos/shared-types';
import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('ingestion:read');
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const countryCode = (url.searchParams.get('countryCode') ?? 'VE').trim().toUpperCase();
  const statusParam = url.searchParams.get('status');
  const statusParsed = statusParam ? LegalDocumentStatusSchema.safeParse(statusParam) : null;
  if (statusParsed && !statusParsed.success) {
    return Response.json({ error: 'Invalid status filter' }, { status: 400 });
  }

  const store = getAdminStore();
  const documents = await store.listIngestionDocuments(countryCode, statusParsed?.data);
  return Response.json({ mode: store.mode, documents }, { status: 200 });
}

export async function POST(request: Request): Promise<Response> {
  const guard = await requireAdmin('ingestion:manage');
  if (!guard.ok) return guard.response;

  const { parseIngestionUploadPayload } = await import('@/lib/admin/ingestion-cloud-stage');
  let rawPayload: unknown;
  try {
    rawPayload = await parseIngestionUploadPayload(request);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : 'Invalid payload' }, { status: 413 });
  }
  if (rawPayload === null) {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = LegalDocumentUploadInputSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }

  const store = getAdminStore();
  const result = await store.stageIngestionDocument(parsed.data, guard.context);
  if (!result.ok) {
    return Response.json(
      { error: result.error, ...(result.code ? { code: result.code } : {}) },
      { status: result.status },
    );
  }
  const status = result.data.queued ? 202 : 201;
  return Response.json({ mode: store.mode, ...result.data }, { status });
}
