import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('usage:read');
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const now = new Date();
  const month = Number(searchParams.get('month')) || now.getMonth() + 1;
  const year = Number(searchParams.get('year')) || now.getFullYear();

  const store = getAdminStore();
  const rows = await store.getUsage(month, year);
  return Response.json({ mode: store.mode, month, year, rows }, { status: 200 });
}
