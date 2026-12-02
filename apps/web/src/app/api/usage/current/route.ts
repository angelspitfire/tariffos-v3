import { billingService, db, isInternalTariffosPlanSlug } from '@tariffos/database';
import { SAAS_PLANS, type ClientCurrentUsageSnapshot } from '@tariffos/shared-types';
import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import { extractPlanFeaturesMeta } from '@/lib/admin/http-helpers';
import { mapDbPaymentStatus, resolveAdminPlanName } from '@/lib/admin/payment-mapper';
import { isCloudModeEnabled } from '@/lib/runtime-config';

export async function GET(): Promise<Response> {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  if (!isCloudModeEnabled()) {
    const usage: ClientCurrentUsageSnapshot = {
      tenantId: 'offline-tenant',
      tenantName: 'Espacio Demo TariffOS',
      planId: 'agencia',
      planName: 'Agencia',
      billingStatus: 'ACTIVE',
      allowOverage: false,
      oneTimeOnly: false,
      allowBatch: true,
      month,
      year,
      used: 18,
      limit: 1000,
      percentUsed: 2,
      inputTokens: 14200,
      outputTokens: 3800,
    };
    return Response.json({ mode: 'offline', usage }, { status: 200 });
  }

  const auth = await resolveCloudTenantContext();
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const tenantDb = db.forTenant(auth.context.tenantId);
  const tenant = await tenantDb.tenant.findUnique({
    where: { id: auth.context.tenantId },
    select: {
      id: true,
      name: true,
      planId: true,
      billingLimit: true,
      billingStatus: true,
      allowOverage: true,
      plan: { select: { name: true, classificationLimit: true, features: true } },
    },
  });

  if (!tenant) {
    return Response.json({ error: 'Tenant not found' }, { status: 404 });
  }

  const isSuperAdmin = Boolean(auth.context.isSuperAdmin);
  const planMeta = extractPlanFeaturesMeta(tenant.plan?.features);
  const isUnlimited =
    isSuperAdmin || planMeta.unlimited || isInternalTariffosPlanSlug(tenant.plan?.name);
  const isOneTime = !isUnlimited && (planMeta.oneTimeOnly || tenant.billingStatus === 'TRIALING');
  const monthly = await billingService.getEffectiveUsage(tenant.id, isOneTime);
  const isPendingInitialActivation =
    !isUnlimited && tenant.billingStatus === 'PAST_DUE' && tenant.billingLimit === 0;
  const limit = isPendingInitialActivation
    ? 0
    : tenant.billingLimit > 0
      ? tenant.billingLimit
      : (tenant.plan?.classificationLimit ?? 0);
  const percentUsed = isUnlimited
    ? 0
    : limit > 0
      ? Math.min(100, Math.round((monthly.count / limit) * 100))
      : 0;

  const latestPaymentRow =
    !isUnlimited && tenant.billingStatus === 'PAST_DUE'
      ? await Promise.resolve(
          tenantDb.payment?.findFirst({
            where: { tenantId: tenant.id },
            orderBy: { createdAt: 'desc' },
            select: { status: true, referenceCode: true, planId: true, rejectionReason: true },
          }),
        ).catch(() => null)
      : null;

  const fallbackPlanName =
    SAAS_PLANS.find((p) => p.planId === tenant.planId || p.planId === tenant.plan?.name)?.name ??
    tenant.plan?.name ??
    'Piloto Operativo';

  const usage: ClientCurrentUsageSnapshot = {
    tenantId: tenant.id,
    tenantName: tenant.name,
    planId: tenant.planId ?? tenant.plan?.name ?? 'pilot',
    planName: isSuperAdmin
      ? 'TariffOS Interno (Ilimitado)'
      : (planMeta.displayName ?? fallbackPlanName),
    billingStatus: isSuperAdmin ? 'ACTIVE' : tenant.billingStatus,
    allowOverage: isUnlimited || tenant.allowOverage,
    ...(isUnlimited ? { unlimited: true } : {}),
    oneTimeOnly: isOneTime,
    allowBatch: isUnlimited || planMeta.allowBatch,
    month: monthly.month,
    year: monthly.year,
    used: monthly.count,
    limit,
    percentUsed,
    inputTokens: monthly.inputTokens,
    outputTokens: monthly.outputTokens,
    ...(latestPaymentRow
      ? {
          latestPayment: {
            status: mapDbPaymentStatus(latestPaymentRow.status),
            referenceCode: latestPaymentRow.referenceCode ?? 'REF-00',
            planName: resolveAdminPlanName(latestPaymentRow.planId),
            ...(latestPaymentRow.rejectionReason
              ? { rejectionReason: latestPaymentRow.rejectionReason }
              : {}),
          },
        }
      : {}),
  };

  return Response.json({ mode: 'cloud', usage }, { status: 200 });
}
