import type { Prisma } from './generated/client';
import {
  evaluateTenantQuotaPrecheck,
  getCurrentMonthYear,
  type CheckBillingLimitOptions,
  type CurrentMonthUsageSnapshot,
} from './billing-policy';
import { getTenantClient } from './client';

export type { CheckBillingLimitOptions, CurrentMonthUsageSnapshot };

class BillingService {
  /**
   * Checks if a tenant is allowed to run new classifications based on status, plan capabilities, and quota.
   * Fail-closed on unknown tenant, canceled/past-due accounts, quota errors, or batch overflow.
   */
  async checkBillingLimit(
    tenantId: string,
    options?: CheckBillingLimitOptions,
  ): Promise<{ allowed: boolean; reason?: string }> {
    try {
      const tenantDb = getTenantClient(tenantId);
      const tenant = await tenantDb.tenant.findUnique({
        where: { id: tenantId },
        select: { billingLimit: true, billingStatus: true, plan: true, allowOverage: true },
      });

      if (!tenant) {
        console.warn(`[BillingService] Tenant not found: ${tenantId}. Blocking classification.`);
        return { allowed: false, reason: 'UNKNOWN_TENANT' };
      }

      const precheck = evaluateTenantQuotaPrecheck(tenant, options);
      if (precheck.immediate) return precheck.immediate;

      let currentCount = 0;
      if (precheck.isLifetimeQuota) {
        const agg = await tenantDb.usageRecord.aggregate({
          where: { tenantId },
          _sum: { count: true },
        });
        currentCount = agg._sum.count ?? 0;
      } else {
        const { month, year } = getCurrentMonthYear();
        const usage = await tenantDb.usageRecord.findUnique({
          where: { tenantId_month_year: { tenantId, month, year } },
          select: { count: true },
        });
        currentCount = usage?.count ?? 0;
      }

      const requested = Math.max(1, options?.requestedCount ?? 1);
      if (precheck.limit > 0 && currentCount + requested > precheck.limit) {
        return tenant.allowOverage
          ? { allowed: true }
          : { allowed: false, reason: 'LIMIT_REACHED' };
      }

      return { allowed: true };
    } catch (err: unknown) {
      console.error(`[BillingService] Error checking limit for tenant ${tenantId}:`, err);
      return { allowed: false, reason: 'QUOTA_CHECK_ERROR' };
    }
  }

  async getCurrentMonthUsage(tenantId: string): Promise<CurrentMonthUsageSnapshot> {
    const { month, year } = getCurrentMonthYear();
    const tenantDb = getTenantClient(tenantId);
    const usage = await tenantDb.usageRecord.findUnique({
      where: { tenantId_month_year: { tenantId, month, year } },
      select: { count: true, inputTokens: true, outputTokens: true },
    });

    return {
      month,
      year,
      count: usage?.count ?? 0,
      inputTokens: usage?.inputTokens ?? 0,
      outputTokens: usage?.outputTokens ?? 0,
    };
  }

  async getEffectiveUsage(
    tenantId: string,
    oneTimeOnly: boolean,
  ): Promise<CurrentMonthUsageSnapshot> {
    if (!oneTimeOnly) {
      return this.getCurrentMonthUsage(tenantId);
    }
    const { month, year } = getCurrentMonthYear();
    const tenantDb = getTenantClient(tenantId);
    const agg = await tenantDb.usageRecord.aggregate({
      where: { tenantId },
      _sum: { count: true, inputTokens: true, outputTokens: true },
    });
    return {
      month,
      year,
      count: agg._sum.count ?? 0,
      inputTokens: agg._sum.inputTokens ?? 0,
      outputTokens: agg._sum.outputTokens ?? 0,
    };
  }

  /**
   * Atomically records classification count and token deltas in a single
   * tenant-scoped existence check + `usageRecord.upsert` roundtrip.
   */
  async recordUsageDelta(
    tenantId: string,
    delta: { count?: number; inputTokens?: number; outputTokens?: number },
  ): Promise<void> {
    const countDelta = Math.max(0, Math.floor(delta.count ?? 0));
    const inputDelta = Math.max(0, Math.floor(delta.inputTokens ?? 0));
    const outputDelta = Math.max(0, Math.floor(delta.outputTokens ?? 0));
    if (countDelta === 0 && inputDelta === 0 && outputDelta === 0) return;

    const { month, year } = getCurrentMonthYear();
    const client = getTenantClient(tenantId);

    try {
      const tenantExists = await client.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true },
      });
      if (!tenantExists) {
        console.warn(`[BillingService] Tenant not found: ${tenantId}. Skipping usage increment.`);
        return;
      }

      if (!client?.usageRecord) {
        console.error(
          `[BillingService] Critical: Prisma client or usageRecord model is missing for tenant ${tenantId}.`,
        );
        return;
      }

      const updateData: Prisma.UsageRecordUpdateInput = { updatedAt: new Date() };
      if (countDelta > 0) updateData.count = { increment: countDelta };
      if (inputDelta > 0) updateData.inputTokens = { increment: inputDelta };
      if (outputDelta > 0) updateData.outputTokens = { increment: outputDelta };

      await client.usageRecord.upsert({
        where: { tenantId_month_year: { tenantId, month, year } },
        update: updateData,
        create: {
          tenantId,
          month,
          year,
          count: countDelta,
          inputTokens: inputDelta,
          outputTokens: outputDelta,
        },
      });
    } catch (err: unknown) {
      console.error(`[BillingService] Failed to increment usage for tenant ${tenantId}:`, err);
    }
  }

  /** Increments usage for the tenant for the current month. */
  async incrementUsage(
    tenantId: string,
    type: 'input' | 'output' | 'classification',
    amount = 1,
  ): Promise<void> {
    return this.recordUsageDelta(tenantId, {
      ...(type === 'classification' ? { count: amount } : {}),
      ...(type === 'input' ? { inputTokens: amount } : {}),
      ...(type === 'output' ? { outputTokens: amount } : {}),
    });
  }

  async incrementUsageTokens(tenantId: string, inputTokens = 0, outputTokens = 0): Promise<void> {
    return this.recordUsageDelta(tenantId, { count: 1, inputTokens, outputTokens });
  }

  async incrementTokenUsage(tenantId: string, inputTokens = 0, outputTokens = 0): Promise<void> {
    return this.recordUsageDelta(tenantId, { inputTokens, outputTokens });
  }
}

export const billingService = new BillingService();

export async function incrementUsage(
  tenantId: string,
  type: 'input' | 'output' | 'classification',
  amount = 1,
) {
  return billingService.incrementUsage(tenantId, type, amount);
}

export async function checkUsageLimit(tenantId: string, options?: CheckBillingLimitOptions) {
  const { allowed, reason } = await billingService.checkBillingLimit(tenantId, options);
  return { allowed, reason };
}
