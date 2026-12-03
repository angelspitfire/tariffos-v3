import { OffboardUserInputSchema } from '@tariffos/shared-types';
import { parseJsonBody, requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; userId: string }> },
): Promise<Response> {
  const guard = await requireAdmin('tenants:deactivate');
  if (!guard.ok) return guard.response;

  const [{ id: tenantId, userId }, rawBody] = await Promise.all([
    context.params,
    parseJsonBody(request),
  ]);
  if (rawBody === null) return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });

  const parsed = OffboardUserInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }

  const store = getAdminStore();
  const result = await store.offboardMember(tenantId, userId, parsed.data, guard.context);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ mode: store.mode, removedUserId: result.data.removedUserId }, { status: 200 });
}
