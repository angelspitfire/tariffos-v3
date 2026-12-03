import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('admin:read');
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const store = getAdminStore();
  const leads = await store.listLeads({
    status: searchParams.get('status')?.trim(),
    country: searchParams.get('country')?.trim().toUpperCase(),
    query: searchParams.get('q')?.trim().toLowerCase(),
  });
  return Response.json({ mode: store.mode, leads }, { status: 200 });
}
