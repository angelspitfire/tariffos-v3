import {
  checkTenantQuota,
  computeSourceSha256,
  formatQuotaErrorResponse,
  persistClassificationOutcome,
  resolveTenantMembershipForUser,
  type PersistClassificationAuditOptions,
} from '@tariffos/runtime';
import { isSuperAdminUser } from '../admin/super-admin';

export {
  checkTenantQuota,
  computeSourceSha256,
  formatQuotaErrorResponse,
  persistClassificationOutcome,
  type PersistClassificationAuditOptions,
};

export interface CloudTenantContext {
  userId: string;
  userEmail: string | null;
  tenantId: string;
  role: string;
  isSuperAdmin?: boolean;
}

export type CloudAuthResult =
  | { ok: true; context: CloudTenantContext }
  | { ok: false; status: 401 | 403; error: string };

export async function resolveCloudTenantContext(): Promise<CloudAuthResult> {
  const { getAuthenticatedUser } = await import('../supabase/server');
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }

  const metaName = user.user_metadata?.full_name;
  const fullName = typeof metaName === 'string' && metaName.trim() ? metaName.trim() : null;
  const resolved = await resolveTenantMembershipForUser(
    { userId: user.id, email: user.email, fullName },
    isSuperAdminUser,
  );
  if (!resolved) {
    return { ok: false, status: 403, error: 'No tenant membership found for user' };
  }

  return {
    ok: true,
    context: {
      userId: user.id,
      userEmail: user.email ?? null,
      tenantId: resolved.tenantId,
      role: resolved.role,
      ...(resolved.isSuperAdmin ? { isSuperAdmin: true } : {}),
    },
  };
}
