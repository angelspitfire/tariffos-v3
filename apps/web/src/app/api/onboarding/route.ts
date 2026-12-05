import {
  db,
  ensureInternalTariffosPlan,
  isInternalTariffosPlanSlug,
  UNLIMITED_QUOTA_SENTINEL,
} from '@tariffos/database';
import {
  isPlatformAdminRole,
  normalizePlatformRole,
} from '@tariffos/runtime';
import { TRIAL_CLASSIFICATION_LIMIT } from '@tariffos/shared-types';
import { extractPlanFeaturesMeta } from '@/lib/admin/http-helpers';
import { invalidatePublicPlansCache } from '@/lib/funnel/public-plans';
import {
  ExpressOnboardingSchema,
  isBootstrapAdminEmail,
} from '@/lib/funnel/onboarding-schema';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = ExpressOnboardingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Validation failed', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (!isCloudModeEnabled()) {
    return Response.json(
      {
        ok: true,
        mode: 'offline',
        profile: {
          id: 'offline-user',
          fullName: data.fullName,
          companyName: data.companyName,
          role: data.role,
          brokerLicense: data.brokerLicense,
          defaultCustomsOffice: data.defaultCustomsOffice ?? '5001 - LA GUAIRA',
          approvalWorkflowMode: data.approvalWorkflowMode,
          defaultIncoterm: data.defaultIncoterm,
          preferredCurrency: data.preferredCurrency,
        },
        tenant: {
          id: 'offline-tenant',
          name: data.companyName,
          taxId: data.taxId,
          countryCode: data.countryCode,
          isOnboarded: true,
        },
      },
      { status: 200 },
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const systemDb = db.forSystem();
  const normalizedEmail = user.email?.trim().toLowerCase() ?? null;
  const adminEntry = normalizedEmail
    ? await systemDb.platformAdmin?.findUnique({
        where: { email: normalizedEmail },
        select: { role: true, isActive: true },
      })
    : null;

  const profile = await systemDb.userProfile.upsert({
    where: { id: user.id },
    update: {
      fullName: data.fullName,
      companyName: data.companyName,
      position: data.role,
      brokerLicense: data.brokerLicense || null,
      defaultCustomsOffice: data.defaultCustomsOffice,
      defaultIncoterm: data.defaultIncoterm,
      preferredCurrency: data.preferredCurrency,
      approvalWorkflowMode: data.approvalWorkflowMode,
    },
    create: {
      id: user.id,
      fullName: data.fullName,
      companyName: data.companyName,
      position: data.role,
      brokerLicense: data.brokerLicense || null,
      defaultCustomsOffice: data.defaultCustomsOffice ?? '5001 - LA GUAIRA',
      defaultIncoterm: data.defaultIncoterm,
      preferredCurrency: data.preferredCurrency,
      approvalWorkflowMode: data.approvalWorkflowMode,
      ...(adminEntry?.isActive ? { role: normalizePlatformRole(adminEntry.role) } : {}),
    },
  });

  const isPlatformAdmin =
    Boolean(adminEntry?.isActive && isPlatformAdminRole(normalizePlatformRole(adminEntry.role))) ||
    isPlatformAdminRole(normalizePlatformRole(profile?.role)) ||
    isBootstrapAdminEmail(normalizedEmail);

  const existingMembership = await systemDb.membership.findFirst({
    where: { userId: user.id },
    select: {
      tenantId: true,
      tenant: { select: { billingStatus: true, planId: true } },
    },
  });

  const normalizedCountry = data.countryCode.trim().toUpperCase();
  const seededCountry = await systemDb.country?.findUnique({
    where: { code: normalizedCountry },
    select: { code: true },
  });
  const resolvedCountryCode = seededCountry?.code ?? 'VE';

  const internalPlan = isPlatformAdmin ? await ensureInternalTariffosPlan(systemDb) : null;
  const safeRequestedSlug = isInternalTariffosPlanSlug(data.selectedPlanId)
    ? 'pilot'
    : data.selectedPlanId;

  const isTrialSelection = !isPlatformAdmin && safeRequestedSlug === 'trial';

  const shouldResolvePlan =
    !isPlatformAdmin &&
    (!existingMembership ||
      existingMembership.tenant?.billingStatus === 'PAST_DUE' ||
      !existingMembership.tenant?.planId);

  const selectedPlan = shouldResolvePlan
    ? ((await systemDb.plan?.findUnique({
        where: { name: safeRequestedSlug },
        select: {
          id: true,
          classificationLimit: true,
          features: true,
          _count: { select: { tenants: true } },
        },
      })) ??
      (isTrialSelection
        ? null
        : await systemDb.plan?.findUnique({
            where: { name: 'pilot' },
            select: {
              id: true,
              classificationLimit: true,
              features: true,
              _count: { select: { tenants: true } },
            },
          })))
    : null;

  const selectedPlanMeta = selectedPlan
    ? extractPlanFeaturesMeta((selectedPlan as { features?: unknown }).features)
    : null;
  const seatLimit = selectedPlanMeta?.maxTrialSeats;
  const alreadyOnSelectedPlan =
    Boolean(selectedPlan) && existingMembership?.tenant?.planId === selectedPlan?.id;
  const needsSeatLock =
    Boolean(selectedPlan) &&
    !internalPlan &&
    seatLimit !== undefined &&
    !alreadyOnSelectedPlan;

  const activateTrialOnExisting =
    isTrialSelection && existingMembership?.tenant?.billingStatus === 'PAST_DUE';

  const persistTenant = async (tx: typeof systemDb) =>
    existingMembership
      ? tx.tenant.update({
          where: { id: existingMembership.tenantId },
          data: {
            name: data.companyName,
            taxId: data.taxId,
            countryCode: resolvedCountryCode,
            ownerName: data.fullName,
            ownerEmail: user.email ?? undefined,
            isOnboarded: true,
            onboardedAt: new Date(),
            ...(selectedPlan?.id && !internalPlan ? { planId: selectedPlan.id } : {}),
            ...(activateTrialOnExisting
              ? {
                  billingStatus: 'TRIALING',
                  billingLimit: TRIAL_CLASSIFICATION_LIMIT,
                  allowOverage: false,
                }
              : {}),
            ...(internalPlan
              ? {
                  planId: internalPlan.id,
                  billingStatus: 'ACTIVE',
                  billingLimit: UNLIMITED_QUOTA_SENTINEL,
                  allowOverage: true,
                }
              : {}),
          },
        })
      : tx.tenant.create({
          data: {
            name: data.companyName,
            taxId: data.taxId,
            countryCode: resolvedCountryCode,
            ownerName: data.fullName,
            ownerEmail: user.email ?? undefined,
            planId: internalPlan ? internalPlan.id : (selectedPlan?.id ?? null),
            billingStatus: isPlatformAdmin
              ? 'ACTIVE'
              : isTrialSelection
                ? 'TRIALING'
                : 'PAST_DUE',
            billingLimit: isPlatformAdmin
              ? UNLIMITED_QUOTA_SENTINEL
              : isTrialSelection
                ? TRIAL_CLASSIFICATION_LIMIT
                : 0,
            allowOverage: isPlatformAdmin,
            isOnboarded: true,
            onboardedAt: new Date(),
            memberships: {
              create: {
                userId: user.id,
                role: 'OWNER',
                email: user.email ?? null,
                name: data.fullName,
                position: data.role,
              },
            },
          },
        });

  let tenant: Awaited<ReturnType<typeof persistTenant>> | null = null;
  let seatLimitExhausted = false;

  if (needsSeatLock && selectedPlan && seatLimit !== undefined) {
    const result = await systemDb.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM public."Plan" WHERE id = ${selectedPlan.id} FOR UPDATE`;
      const usedSeats = await tx.tenant.count({ where: { planId: selectedPlan.id } });
      if (usedSeats >= seatLimit) {
        return { conflict: true as const, tenant: null };
      }
      const saved = await persistTenant(tx as unknown as typeof systemDb);
      return { conflict: false as const, tenant: saved };
    });
    seatLimitExhausted = result.conflict;
    tenant = result.tenant;
  } else {
    tenant = await persistTenant(systemDb);
  }

  if (seatLimitExhausted) {
    invalidatePublicPlansCache();
    return Response.json(
      {
        error:
          'Los cupos de Prueba Gratis se agotaron por ahora. Selecciona Piloto Operativo o Agencia para continuar.',
      },
      { status: 409 },
    );
  }

  if (needsSeatLock) {
    invalidatePublicPlansCache();
  }

  const skipPaymentActivation =
    isPlatformAdmin ||
    tenant?.billingStatus === 'ACTIVE' ||
    tenant?.billingStatus === 'TRIALING';

  return Response.json(
    { ok: true, mode: 'cloud', profile, tenant, skipPaymentActivation },
    { status: 200 },
  );
}
