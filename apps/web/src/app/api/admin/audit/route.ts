import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('audit:read');
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const store = getAdminStore();
  const logs = await store.listAuditLogs({
    tenantId: searchParams.get('tenantId')?.trim(),
    action: searchParams.get('action')?.trim(),
  });
  return Response.json({ mode: store.mode, logs }, { status: 200 });
}
