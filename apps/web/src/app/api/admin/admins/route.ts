import { requireAdmin } from '@/lib/admin/http-helpers';
import { getAdminStore } from '@/lib/admin/store';

const CLI_ONLY_RESPONSE = {
  error:
    'La creación y revocación de administradores solo está permitida desde la consola local (pnpm admin:users).',
  code: 'CLI_ONLY_ADMIN_MANAGEMENT',
} as const;

export async function GET(): Promise<Response> {
  const guard = await requireAdmin('admins:manage');
  if (!guard.ok) return guard.response;

  const store = getAdminStore();
  const data = await store.listPlatformAdmins();
  return Response.json({ mode: store.mode, ...data }, { status: 200 });
}

export async function POST(): Promise<Response> {
  const guard = await requireAdmin('admins:manage');
  if (!guard.ok) return guard.response;
  return Response.json(CLI_ONLY_RESPONSE, { status: 403 });
}

export async function PATCH(): Promise<Response> {
  const guard = await requireAdmin('admins:manage');
  if (!guard.ok) return guard.response;
  return Response.json(CLI_ONLY_RESPONSE, { status: 403 });
}
