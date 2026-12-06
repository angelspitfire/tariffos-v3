import {
  db,
  ensureInternalTariffosPlan,
  isInternalTariffosPlanSlug,
  UNLIMITED_QUOTA_SENTINEL,
} from '@tariffos/database';
import { COURTESY_ONBOARDING_LIMIT, TRIAL_CLASSIFICATION_LIMIT } from '@tariffos/shared-types';
import { extractPlanFeaturesMeta } from '@/lib/admin/http-helpers';
import { invalidatePublicPlansCache } from '@/lib/funnel/public-plans';
import type { ExpressOnboardingInput } from '@/lib/funnel/onboarding-schema';

type SystemDb = ReturnType<typeof db.forSystem>;

export interface ExistingMembershipSnapshot {
  tenantId: string;
  tenant?: {
    billingStatus: string | null;
    planId: string | null;
    billingLimit?: number | null;
  } | null;
}

const PLAN_SELECT = {
  id: true,
  classificationLimit: true,
  features: true,
  _count: { select: { tenants: true } },
} as const;

export async function provisionOnboardingTenant(params: {
  systemDb: SystemDb;
  user: { id: string; email?: string | null };
  data: ExpressOnboardingInput;
  isPlatformAdmin: boolean;
  existingMembership: ExistingMembershipSnapshot | null;
}) {
  const { systemDb, user, data, isPlatformAdmin, existingMembership } = params;
  const normalizedCountry = data.countryCode.trim().toUpperCase();
  const seededCountry = await systemDb.country?.findUnique({
    where: { code: normalizedCountry },
    select: { code: true },
  });
  const resolvedCountryCode = seededCountry?.code ?? 'VE';

  const internalPlan = isPlatformAdmin ? await ensureInternalTariffosPlan(systemDb) : null;
  const safeRequestedSlug = isInternalTariffosPlanSlug(data.selectedPlanId) ? 'pilot' : data.selectedPlanId;
  const isTrialSelection = !isPlatformAdmin && safeRequestedSlug === 'trial';
  const canClaimCourtesy =
    !isPlatformAdmin &&
    Boolean(data.courtesyStarter) &&
    !isTrialSelection &&
    (!existingMembership ||
      (existingMembership.tenant?.billingStatus === 'PAST_DUE' &&
        (existingMembership.tenant?.billingLimit ?? 0) === 0));

  const shouldResolvePlan =
    !isPlatformAdmin &&
    (!existingMembership || existingMembership.tenant?.billingStatus === 'PAST_DUE' || !existingMembership.tenant?.planId);

  const selectedPlan = shouldResolvePlan
    ? ((await systemDb.plan?.findUnique({ where: { name: safeRequestedSlug }, select: PLAN_SELECT })) ??
      (isTrialSelection ? null : await systemDb.plan?.findUnique({ where: { name: 'pilot' }, select: PLAN_SELECT })))
    : null;

  const selectedPlanMeta = selectedPlan
    ? extractPlanFeaturesMeta((selectedPlan as { features?: unknown }).features)
    : null;
  const seatLimit = selectedPlanMeta?.maxTrialSeats;
  const alreadyOnSelectedPlan = Boolean(selectedPlan) && existingMembership?.tenant?.planId === selectedPlan?.id;
  const needsSeatLock = Boolean(selectedPlan) && !internalPlan && seatLimit !== undefined && !alreadyOnSelectedPlan;
  const activateTrialOnExisting =
    isTrialSelection &&
    existingMembership?.tenant?.billingStatus === 'PAST_DUE' &&
    (existingMembership.tenant?.billingLimit ?? 0) === 0;

  const grantTrialOnExisting = activateTrialOnExisting || canClaimCourtesy;
  const existingTrialLimit = activateTrialOnExisting ? TRIAL_CLASSIFICATION_LIMIT : COURTESY_ONBOARDING_LIMIT;
  const newBillingStatus = isPlatformAdmin
    ? 'ACTIVE'
    : isTrialSelection || canClaimCourtesy
      ? 'TRIALING'
      : 'PAST_DUE';
  const newBillingLimit = isPlatformAdmin
    ? UNLIMITED_QUOTA_SENTINEL
    : isTrialSelection
      ? TRIAL_CLASSIFICATION_LIMIT
      : canClaimCourtesy
        ? COURTESY_ONBOARDING_LIMIT
        : 0;

  const persistTenant = async (tx: SystemDb) =>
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
            ...(grantTrialOnExisting ? { billingStatus: 'TRIALING', billingLimit: existingTrialLimit, allowOverage: false } : {}),
            ...(internalPlan
              ? { planId: internalPlan.id, billingStatus: 'ACTIVE', billingLimit: UNLIMITED_QUOTA_SENTINEL, allowOverage: true }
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
            billingStatus: newBillingStatus,
            billingLimit: newBillingLimit,
            allowOverage: isPlatformAdmin,
            isOnboarded: true,
            onboardedAt: new Date(),
            memberships: {
              create: { userId: user.id, role: 'OWNER', email: user.email ?? null, name: data.fullName, position: data.role },
            },
          },
        });

  if (needsSeatLock && selectedPlan && seatLimit !== undefined) {
    const result = await systemDb.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM public."Plan" WHERE id = ${selectedPlan.id} FOR UPDATE`;
      const usedSeats = await tx.tenant.count({ where: { planId: selectedPlan.id } });
      if (usedSeats >= seatLimit) return { conflict: true as const, tenant: null };
      const saved = await persistTenant(tx as unknown as SystemDb);
      return { conflict: false as const, tenant: saved };
    });
    if (result.conflict) {
      invalidatePublicPlansCache();
      return { seatLimitExhausted: true as const, tenant: null };
    }
    invalidatePublicPlansCache();
    return { seatLimitExhausted: false as const, tenant: result.tenant };
  }

  return { seatLimitExhausted: false as const, tenant: await persistTenant(systemDb) };
}
