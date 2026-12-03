import type { PlatformAdminContext } from '@/lib/admin/admin-session';

export interface CloudAuditPayload {
  actor: PlatformAdminContext;
  action: string;
  targetType: string;
  targetId: string;
  tenantId?: string | null;
  reason?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
}

/** Lazy bridge for @tariffos/database helpers so route unit tests mocking only prisma keep passing. */
export async function writeCloudAdminAudit(txOrClient: unknown, payload: CloudAuditPayload): Promise<void> {
  const { recordAdminAudit } = await import('@tariffos/database');
  await recordAdminAudit(txOrClient as Parameters<typeof recordAdminAudit>[0], {
    actorUserId: payload.actor.userId,
    actorEmail: payload.actor.userEmail,
    actorRole: payload.actor.role,
    action: payload.action,
    targetType: payload.targetType,
    targetId: payload.targetId,
    ...(payload.tenantId !== undefined ? { tenantId: payload.tenantId ?? undefined } : {}),
    ...(payload.reason !== undefined ? { reason: payload.reason ?? undefined } : {}),
    ...(payload.beforeState !== undefined
      ? { beforeState: structuredClone(payload.beforeState) as Parameters<typeof recordAdminAudit>[1]['beforeState'] }
      : {}),
    ...(payload.afterState !== undefined
      ? { afterState: structuredClone(payload.afterState) as Parameters<typeof recordAdminAudit>[1]['afterState'] }
      : {}),
  });
}

export async function readCloudEmailProviderStatus() {
  const { getSuperAdminEmailProviderStatus } = await import('@tariffos/database');
  return getSuperAdminEmailProviderStatus();
}

export async function isInternalTariffosPlan(slug: string): Promise<boolean> {
  const { isInternalTariffosPlanSlug } = await import('@tariffos/database');
  return isInternalTariffosPlanSlug(slug);
}
