import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(): Promise<Response> {
  const guard = await requireAdmin('admin:read');
  if (!guard.ok) return guard.response;

  const store = getAdminStore();
  const overview = await store.getOverview();
  return Response.json({ mode: store.mode, overview }, { status: 200 });
}
