import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const guard = await requireAdmin('ai_quality:read');
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const artifact = await getAdminStore().getAiQualityDetail(id);
  if (!artifact) {
    return Response.json({ error: 'Artifact not found' }, { status: 404 });
  }
  return Response.json({ artifact }, { status: 200 });
}
