import {
  billingService,
  prisma,
  provisionInternalAdminWorkspace,
  type ProvisionInternalWorkspaceClient,
} from '@tariffos/database';
import { normalizePlatformRole } from './platform-role.js';

export function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const raw = process.env.PLATFORM_ADMIN_EMAILS ?? '';
  if (!raw.trim()) return false;
  const normalized = email.trim().toLowerCase();
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) => entry.length > 0 && entry === normalized);
}

export async function isSuperAdminUser(params: {
  userId?: string | null;
  email?: string | null;
}): Promise<boolean> {
  let resolvedEmail = params.email?.trim().toLowerCase() || null;

  if (!resolvedEmail && params.userId) {
    const membership = await prisma.membership?.findFirst({
      where: { userId: params.userId },
      select: { email: true },
    });
    resolvedEmail = membership?.email?.trim().toLowerCase() || null;
  }

  if (resolvedEmail) {
    const adminEntry = await prisma.platformAdmin?.findUnique({
      where: { email: resolvedEmail },
      select: { role: true, isActive: true },
    });
    if (adminEntry) {
      return Boolean(adminEntry.isActive && normalizePlatformRole(adminEntry.role) === 'super_admin');
    }
  }

  if (isBootstrapAdminEmail(resolvedEmail)) {
    return true;
  }

  if (params.userId) {
    const profile = await prisma.userProfile?.findUnique({
      where: { id: params.userId },
      select: { role: true },
    });
    if (normalizePlatformRole(profile?.role) === 'super_admin') {
      return true;
    }
  }

  return false;
}

export interface ResolvedTenantMembership {
  tenantId: string;
  role: string;
  isSuperAdmin: boolean;
}

/**
 * Resolves tenant membership for an authenticated user, auto-provisioning the
 * internal workspace when an active `super_admin` has no membership row yet.
 */
export async function resolveTenantMembershipForUser(
  params: { userId: string; email?: string | null; fullName?: string | null },
  superAdminCheck: typeof isSuperAdminUser = isSuperAdminUser,
): Promise<ResolvedTenantMembership | null> {
  const membership = await prisma.membership.findFirst({
    where: { userId: params.userId },
    select: { tenantId: true, role: true, email: true },
  });
  const superAdmin = await superAdminCheck({
    userId: params.userId,
    email: params.email ?? membership?.email ?? null,
  });

  let tenantId = membership?.tenantId ?? null;
  let role = membership?.role ?? 'OWNER';

  if (!tenantId && superAdmin) {
    const fullName =
      params.fullName?.trim() || params.email?.split('@')[0] || 'Super Admin';
    const provisioned = await provisionInternalAdminWorkspace(
      prisma as unknown as ProvisionInternalWorkspaceClient,
      {
        userId: params.userId,
        email: params.email ?? `${params.userId}@tariffos.internal`,
        fullName,
        role: 'super_admin',
      },
    );
    tenantId = provisioned.tenantId;
    role = 'OWNER';
  }

  if (!tenantId) return null;
  return { tenantId, role, isSuperAdmin: superAdmin };
}

export async function checkTenantQuota(
  tenantId: string,
  options?: { requestedCount?: number; isBatch?: boolean; isSuperAdmin?: boolean },
) {
  if (options?.isSuperAdmin) {
    return { allowed: true };
  }
  const billingOptions =
    options?.requestedCount !== undefined || options?.isBatch !== undefined
      ? {
          ...(options.requestedCount !== undefined ? { requestedCount: options.requestedCount } : {}),
          ...(options.isBatch !== undefined ? { isBatch: options.isBatch } : {}),
        }
      : undefined;
  return billingService.checkBillingLimit(tenantId, billingOptions);
}

export function formatQuotaErrorResponse(
  reason = 'LIMIT_REACHED',
  options?: { isBatch?: boolean },
): {
  status: number;
  error: string;
  reason: string;
} {
  const status =
    reason === 'ACCOUNT_CANCELED' || reason === 'BATCH_NOT_IN_PLAN'
      ? 403
      : reason === 'QUOTA_CHECK_ERROR'
        ? 503
        : 402;
  const error =
    reason === 'ACCOUNT_CANCELED'
      ? 'Cuenta dada de baja. Contacta a soporte.'
      : reason === 'BATCH_NOT_IN_PLAN'
        ? 'Tu plan actual no incluye procesamiento masivo por lotes.'
        : reason === 'PAST_DUE'
          ? options?.isBatch
            ? 'Activa tu Piloto Operativo o Plan Agencia para procesar lotes.'
            : 'Activa tu Piloto Operativo o Plan Agencia para ejecutar clasificaciones.'
          : reason === 'QUOTA_CHECK_ERROR'
            ? options?.isBatch
              ? 'No pudimos verificar tu cuota en este momento. Intenta nuevamente.'
              : 'No pudimos validar tu cuota de servicio. Intenta nuevamente.'
            : options?.isBatch
              ? 'El tamaño del lote excede tu cuota disponible.'
              : 'Classification quota reached';
  return { status, error, reason };
}
