import type { AdminPermission } from '@tariffos/shared-types';
import {
  resolvePlatformAdminContext,
  type PlatformAdminContext,
} from './admin-session';
export { parsePlanFeatures as extractPlanFeaturesMeta } from './plan-features-codec';

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function requireAdmin(
  permission: AdminPermission,
): Promise<{ ok: true; context: PlatformAdminContext } | { ok: false; response: Response }> {
  const auth = await resolvePlatformAdminContext(permission);
  if (!auth.ok) {
    return {
      ok: false,
      response: Response.json({ error: auth.error }, { status: auth.status }),
    };
  }
  return { ok: true, context: auth.context };
}
