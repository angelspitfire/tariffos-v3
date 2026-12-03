import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('admin:read');
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const store = getAdminStore();
  const tenants = await store.listTenants({
    query: searchParams.get('q')?.trim().toLowerCase(),
    status: searchParams.get('status')?.trim(),
    planId: searchParams.get('planId')?.trim(),
    countryCode: searchParams.get('countryCode')?.trim().toUpperCase(),
  });
  return Response.json({ mode: store.mode, tenants }, { status: 200 });
}
