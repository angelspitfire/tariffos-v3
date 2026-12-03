import {
  AdminRecordManualPaymentInputSchema,
  AdminVerifyPaymentInputSchema,
} from '@tariffos/shared-types';
import { parseJsonBody, requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(request: Request): Promise<Response> {
  const guard = await requireAdmin('billing:read');
  if (!guard.ok) return guard.response;

  const statusFilter = new URL(request.url).searchParams.get('status')?.trim();
  const store = getAdminStore();
  const payments = await store.listPayments(statusFilter);
  return Response.json({ mode: store.mode, payments }, { status: 200 });
}

export async function POST(request: Request): Promise<Response> {
  const guard = await requireAdmin('billing:approve');
  if (!guard.ok) return guard.response;

  const rawBody = await parseJsonBody(request);
  if (rawBody === null) return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });

  const parsed = AdminRecordManualPaymentInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }

  const store = getAdminStore();
  const result = await store.recordManualPayment(parsed.data, guard.context);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ mode: store.mode, payment: result.data }, { status: 201 });
}

export async function PATCH(request: Request): Promise<Response> {
  const guard = await requireAdmin('billing:approve');
  if (!guard.ok) return guard.response;

  const rawBody = await parseJsonBody(request);
  if (rawBody === null) return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });

  const parsed = AdminVerifyPaymentInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }

  const store = getAdminStore();
  const result = await store.verifyPayment(parsed.data, guard.context);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ mode: store.mode, payment: result.data }, { status: 200 });
}
