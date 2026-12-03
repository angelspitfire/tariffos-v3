import type {
  ManualPaymentRecord,
  SubscriptionBillingCycle,
  SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import { computeEligiblePilotCredit, type EligiblePilotCredit } from './pilot-credit';

export interface PlanOfferResolution {
  plan: SubscriptionPlanConfig;
  isOneTime: boolean;
  isAnnualOnly: boolean;
  isCustomPricing: boolean;
  isFree: boolean;
  isPaidPlan: boolean;
  effectiveCycle: SubscriptionBillingCycle;
  showAnnual: boolean;
  listAmountUsd: number;
  creditApplied: EligiblePilotCredit | null;
  payableAmountUsd: number;
  priceText: string;
  priceSuffix: string;
  compactPriceLabel: string;
  monthlyEquivalentUsd: number | null;
  estimatedUnitCostUsd: number | null;
  annualSavingsUsd: number;
}

export function isPlanAnnualOnly(plan: SubscriptionPlanConfig): boolean {
  return Boolean(plan.annualOnly) || (plan.monthlyPriceUsd === 0 && plan.annualPriceUsd > 0);
}

export function isPlanOneTime(plan: SubscriptionPlanConfig): boolean {
  return Boolean(plan.oneTimeOnly);
}

export function isPlanCustomPricing(plan: SubscriptionPlanConfig): boolean {
  return Boolean(plan.customPricing) || plan.planId === 'corporate';
}

export function isPlanFree(plan: SubscriptionPlanConfig): boolean {
  return !isPlanCustomPricing(plan) && plan.monthlyPriceUsd === 0 && plan.annualPriceUsd === 0;
}

/** Resolves effective cycle, display labels, unit economics, and Pilot credit for a subscription plan. */
export function resolvePlanOffer(
  plan: SubscriptionPlanConfig,
  requestedCycle: SubscriptionBillingCycle,
  payments?: readonly ManualPaymentRecord[],
): PlanOfferResolution {
  const isOneTime = isPlanOneTime(plan);
  const isAnnualOnly = isPlanAnnualOnly(plan);
  const isCustomPricing = isPlanCustomPricing(plan);
  const isFree = isPlanFree(plan);
  const isPaidPlan = !isFree && !isCustomPricing;

  const effectiveCycle: SubscriptionBillingCycle = isCustomPricing
    ? 'custom'
    : isOneTime
      ? 'monthly'
      : isAnnualOnly
        ? 'annual'
        : requestedCycle === 'annual'
          ? 'annual'
          : 'monthly';

  const showAnnual = !isCustomPricing && !isOneTime && (isAnnualOnly || effectiveCycle === 'annual');
  const listAmountUsd = isCustomPricing ? 0 : showAnnual ? plan.annualPriceUsd : plan.monthlyPriceUsd;

  const pilotCredit = payments ? computeEligiblePilotCredit(payments) : null;
  const creditApplied = plan.planId === 'agencia' && pilotCredit ? pilotCredit : null;
  const payableAmountUsd = creditApplied
    ? Math.max(0, listAmountUsd - creditApplied.amountUsd)
    : listAmountUsd;

  const monthlyEquivalentUsd =
    showAnnual && plan.annualPriceUsd > 0 ? Math.round(plan.annualPriceUsd / 12) : null;
  const estimatedUnitCostUsd =
    !isCustomPricing && !isFree && plan.monthlyQuota > 0 && listAmountUsd > 0
      ? (showAnnual ? listAmountUsd / 12 : listAmountUsd) / plan.monthlyQuota
      : null;
  const annualSavingsUsd =
    plan.monthlyPriceUsd > 0 && plan.annualPriceUsd > 0
      ? Math.max(0, plan.monthlyPriceUsd * 12 - plan.annualPriceUsd)
      : 0;

  const priceText = isCustomPricing ? 'A medida' : `$${listAmountUsd.toLocaleString('en-US')}`;
  const priceSuffix = isOneTime ? 'USD, pago único' : `USD/${showAnnual ? 'año' : 'mes'}`;
  const compactPriceLabel = isCustomPricing
    ? 'A medida'
    : isOneTime
      ? `${priceText} pago único`
      : isFree
        ? '$0'
        : `${priceText}/${showAnnual ? 'año' : 'mes'}`;

  return {
    plan,
    isOneTime,
    isAnnualOnly,
    isCustomPricing,
    isFree,
    isPaidPlan,
    effectiveCycle,
    showAnnual,
    listAmountUsd,
    creditApplied,
    payableAmountUsd,
    priceText,
    priceSuffix,
    compactPriceLabel,
    monthlyEquivalentUsd,
    estimatedUnitCostUsd,
    annualSavingsUsd,
  };
}
