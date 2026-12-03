import { CountryConfigInputSchema } from '@tariffos/shared-types';
import { parseJsonBody, requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(): Promise<Response> {
  const guard = await requireAdmin('ingestion:read');
  if (!guard.ok) return guard.response;

  const store = getAdminStore();
  const countries = await store.listIngestionCountries();
  return Response.json({ mode: store.mode, countries }, { status: 200 });
}

export async function POST(request: Request): Promise<Response> {
  const guard = await requireAdmin('ingestion:manage');
  if (!guard.ok) return guard.response;

  const rawBody = await parseJsonBody(request);
  if (rawBody === null) {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = CountryConfigInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Validation failed', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const store = getAdminStore();
  const country = await store.upsertIngestionCountry(parsed.data, guard.context);
  return Response.json({ mode: store.mode, country }, { status: 201 });
}
