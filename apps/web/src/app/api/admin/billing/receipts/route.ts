import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('billing:read');
  if (!guard.ok) return guard.response;

  const key = new URL(request.url).searchParams.get('key')?.trim();
  if (!key || !key.includes('/') || key.includes('..')) {
    return Response.json({ error: 'Clave de comprobante inválida.' }, { status: 400 });
  }

  const store = getAdminStore();
  const result = await store.getReceiptSignedUrl(key);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ signedUrl: result.data }, { status: 200 });
}
