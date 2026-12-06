import { TRIAL_MAX_BATCH_ROWS } from '@tariffos/shared-types';
import { isInternalTariffosPlanSlug } from './internal-plan';

export interface CurrentMonthUsageSnapshot {
  month: number;
  year: number;
  count: number;
  inputTokens: number;
  outputTokens: number;
}

export interface CheckBillingLimitOptions {
  requestedCount?: number;
  isBatch?: boolean;
}

export interface BillingPlanFlags {
  oneTimeOnly: boolean;
  allowBatch: boolean;
  unlimited: boolean;
}

export function getCurrentMonthYear(): { month: number; year: number } {
  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

export function extractBillingPlanFlags(features: unknown): BillingPlanFlags {
  if (!features || typeof features !== 'object' || Array.isArray(features)) {
    return { oneTimeOnly: false, allowBatch: true, unlimited: false };
  }
  const record = features as Record<string, unknown>;
  return {
    oneTimeOnly: Boolean(record.oneTimeOnly),
    allowBatch: record.allowBatch === undefined ? true : Boolean(record.allowBatch),
    unlimited: Boolean(record.unlimited),
  };
}

export interface TenantQuotaSnapshot {
  billingLimit: number;
  billingStatus: string;
  allowOverage: boolean;
  plan?: {
    name?: string | null;
    features?: unknown;
    classificationLimit?: number | null;
    maxClassifications?: number | null;
  } | null;
}

/** Evaluates pre-usage tenant eligibility (`status`, plan batch capability, unlimited flag, and resolved limit). */
export function evaluateTenantQuotaPrecheck(
  tenant: TenantQuotaSnapshot,
  options?: CheckBillingLimitOptions,
):
  | { immediate: { allowed: boolean; reason?: string } }
  | { immediate: null; limit: number; isLifetimeQuota: boolean } {
  if (tenant.billingStatus === 'CANCELED') {
    return { immediate: { allowed: false, reason: 'ACCOUNT_CANCELED' } };
  }
  if (tenant.billingStatus === 'PAST_DUE') {
    return { immediate: { allowed: false, reason: 'PAST_DUE' } };
  }
  if (tenant.billingStatus !== 'ACTIVE' && tenant.billingStatus !== 'TRIALING') {
    return { immediate: { allowed: false, reason: 'LIMIT_REACHED' } };
  }

  const planFlags = extractBillingPlanFlags(tenant.plan?.features);
  if (options?.isBatch) {
    if (tenant.billingStatus === 'TRIALING') {
      const count = options.requestedCount ?? 1;
      if (count <= 0 || count > TRIAL_MAX_BATCH_ROWS) {
        return { immediate: { allowed: false, reason: 'BATCH_NOT_IN_PLAN' } };
      }
    } else if (!planFlags.allowBatch) {
      return { immediate: { allowed: false, reason: 'BATCH_NOT_IN_PLAN' } };
    }
  }

  if (planFlags.unlimited || isInternalTariffosPlanSlug(tenant.plan?.name)) {
    return { immediate: { allowed: true } };
  }

  const planLimit = tenant.plan?.classificationLimit ?? tenant.plan?.maxClassifications ?? 0;
  const limit = tenant.billingLimit > 0 ? tenant.billingLimit : planLimit;
  if (limit <= 0 && !tenant.allowOverage) {
    return { immediate: { allowed: false, reason: 'LIMIT_REACHED' } };
  }

  return {
    immediate: null,
    limit,
    isLifetimeQuota: planFlags.oneTimeOnly || tenant.billingStatus === 'TRIALING',
  };
}
