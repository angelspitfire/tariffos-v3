import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const guard = await requireAdmin('ingestion:read');
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const store = getAdminStore();
  const result = await store.getIngestionDraftDiff(id);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ mode: store.mode, diff: result.data }, { status: 200 });
}
