import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const guard = await requireAdmin('ingestion:manage');
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const store = getAdminStore();
  const result = await store.publishIngestionDraft(id, guard.context);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ mode: store.mode, result: result.data }, { status: 200 });
}
