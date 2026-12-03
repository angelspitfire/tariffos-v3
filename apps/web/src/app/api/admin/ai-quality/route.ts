import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

function parseBoundedLimit(raw: string | null): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIMIT;
  return Math.min(Math.floor(parsed), MAX_LIMIT);
}

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('ai_quality:read');
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const maxConfidenceRaw = searchParams.get('maxConfidence');
  const maxConfidence =
    maxConfidenceRaw && Number.isFinite(Number(maxConfidenceRaw)) ? Number(maxConfidenceRaw) : null;

  const store = getAdminStore();
  const result = await store.listAiQuality({
    tenantId: searchParams.get('tenantId')?.trim() || '',
    modelFilter: searchParams.get('model')?.trim().toLowerCase() || '',
    q: searchParams.get('q')?.trim().toLowerCase() || '',
    maxConfidence,
    limit: parseBoundedLimit(searchParams.get('limit')),
  });

  return Response.json(result, { status: 200 });
}
