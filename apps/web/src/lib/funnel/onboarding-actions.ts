import type {
  SubscriptionBillingCycle,
  SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import {
  FUNNEL_JURISDICTIONS,
  readSelectedPlan,
  saveMockProfile,
  saveSelectedPlan,
  type OnboardingProfileDraft,
} from './funnel-storage';
import { resolvePlanOffer } from './plan-pricing';

export interface ResolvedPlanPricing {
  matchedPlan?: SubscriptionPlanConfig;
  isOneTime: boolean;
  isPaidPlan: boolean;
  effectiveCycle: SubscriptionBillingCycle;
}

export function resolvePlanPricing(
  plans: readonly SubscriptionPlanConfig[],
  selectedPlanId: string,
  billingCycle: SubscriptionBillingCycle,
): ResolvedPlanPricing {
  const matchedPlan =
    plans.find((p) => p.planId === selectedPlanId) ??
    (selectedPlanId === 'trial' ? undefined : plans[0]);
  if (!matchedPlan) return { matchedPlan: undefined, isOneTime: false, isPaidPlan: true, effectiveCycle: billingCycle };
  const offer = resolvePlanOffer(matchedPlan, billingCycle);
  return { matchedPlan, isOneTime: offer.isOneTime, isPaidPlan: offer.isPaidPlan, effectiveCycle: offer.effectiveCycle };
}

export interface InitialOnboardingPlan {
  planId: string;
  billingCycle: SubscriptionBillingCycle;
  preselected: boolean;
}

export function resolveInitialOnboardingPlan(params: {
  urlPlan: string | null;
  urlCycle: string | null;
}): InitialOnboardingPlan {
  const stored = readSelectedPlan();
  if (params.urlPlan) {
    const billingCycle: SubscriptionBillingCycle =
      params.urlCycle === 'annual' ? 'annual' : 'monthly';
    return { planId: params.urlPlan, billingCycle, preselected: true };
  }
  if (stored?.planId) {
    return {
      planId: stored.planId,
      billingCycle: stored.billingCycle,
      preselected: true,
    };
  }
  return { planId: 'pilot', billingCycle: 'monthly', preselected: false };
}

export interface PersistOnboardingResult {
  ok: boolean;
  error: string | null;
  skipPaymentActivation?: boolean;
  requiresReauth?: boolean;
}

interface OnboardingApiPayload {
  error?: string;
  issues?: Array<{ message?: string }>;
  skipPaymentActivation?: boolean;
  tenant?: {
    billingStatus?: string;
  };
}

export async function persistOnboardingProfile(
  profile: OnboardingProfileDraft,
  isCloud: boolean,
  options?: { courtesyStarter?: boolean },
): Promise<PersistOnboardingResult> {
  const courtesyStarter = Boolean(options?.courtesyStarter);
  saveMockProfile(profile);
  saveSelectedPlan(
    !isCloud && courtesyStarter ? 'trial' : profile.selectedPlanId,
    profile.selectedBillingCycle,
  );

  if (!isCloud) {
    return { ok: true, error: null, skipPaymentActivation: courtesyStarter };
  }

  const matchedJurisdiction = FUNNEL_JURISDICTIONS.find(
    (jur) => jur.id === profile.defaultJurisdictionId,
  );
  const countryCode = matchedJurisdiction?.countryCode ?? 'VE';

  const res = await fetch('/api/onboarding', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: profile.fullName,
      companyName: profile.companyName,
      role: profile.role,
      brokerLicense: profile.brokerLicense,
      taxId: profile.taxId?.trim() || undefined,
      countryCode,
      defaultJurisdictionId: profile.defaultJurisdictionId,
      defaultCustomsOffice: profile.defaultCustomsOffice || undefined,
      defaultIncoterm: profile.defaultIncoterm,
      preferredCurrency: profile.preferredCurrency,
      approvalWorkflowMode: profile.approvalWorkflowMode,
      selectedPlanId: profile.selectedPlanId,
      selectedBillingCycle: profile.selectedBillingCycle,
      ...(courtesyStarter ? { courtesyStarter: true } : {}),
    }),
  });

  if (!res.ok) {
    if (res.status === 401) {
      return {
        ok: false,
        requiresReauth: true,
        error: 'Tu sesión expiró. Inicia sesión nuevamente para guardar tu perfil.',
      };
    }
    const errPayload = (await res.json().catch(() => null)) as OnboardingApiPayload | null;
    const issueMessage = errPayload?.issues?.find((issue) => Boolean(issue.message?.trim()))?.message;
    const serverError =
      errPayload?.error && errPayload.error !== 'Validation failed' ? errPayload.error : null;
    return {
      ok: false,
      error:
        issueMessage ||
        serverError ||
        'No pudimos guardar tu perfil en el servidor. Intenta nuevamente.',
    };
  }

  const payload = (await res.json().catch(() => null)) as OnboardingApiPayload | null;

  const skipPaymentActivation = Boolean(
    payload?.skipPaymentActivation ||
      payload?.tenant?.billingStatus === 'ACTIVE' ||
      payload?.tenant?.billingStatus === 'TRIALING',
  );

  return { ok: true, error: null, skipPaymentActivation };
}
