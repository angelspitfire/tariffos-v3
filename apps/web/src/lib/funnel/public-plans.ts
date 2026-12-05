import { isInternalTariffosPlanSlug, prisma } from '@tariffos/database';
import {
  DEFAULT_PAYMENT_INSTRUCTIONS,
  SAAS_PLANS,
  type SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import { extractPlanFeaturesMeta } from '@/lib/admin/http-helpers';
import { getOfflineAdminState } from '@/lib/admin/offline-store';
import { isCloudModeEnabled } from '@/lib/runtime-config';

const LEGACY_HIDDEN_SLUGS = new Set(['trial', 'basico', 'profesional', 'pro', 'corporate']);
const PUBLIC_PLANS_CACHE_TTL_MS = 60_000;

interface PublicPlansCacheEntry {
  plans: SubscriptionPlanConfig[];
  expiresAt: number;
}

const globalForPublicPlans = globalThis as unknown as {
  __tariffosPublicPlansCache?: PublicPlansCacheEntry | null;
  __tariffosPublicPlansInFlight?: Promise<SubscriptionPlanConfig[]> | null;
};

/** Invalidates the in-memory public plans TTL cache and any in-flight request. */
export function invalidatePublicPlansCache(): void {
  globalForPublicPlans.__tariffosPublicPlansCache = null;
  globalForPublicPlans.__tariffosPublicPlansInFlight = null;
}

function isExplicitlyPublicInJson(rawFeatures: unknown): boolean {
  if (!rawFeatures || typeof rawFeatures !== 'object' || Array.isArray(rawFeatures)) {
    return false;
  }
  return (rawFeatures as Record<string, unknown>).isPublic === true;
}

function buildSortOrder(
  slug: string,
  fallbackIdx: number,
  options?: { isCustomPricing?: boolean; metaSortOrder?: number },
): number {
  if (options?.isCustomPricing) return 1000 + (options.metaSortOrder ?? fallbackIdx);
  if (typeof options?.metaSortOrder === 'number') return options.metaSortOrder;
  const staticIdx = SAAS_PLANS.findIndex((p) => p.planId === slug);
  return staticIdx >= 0 ? staticIdx + 1 : 100 + fallbackIdx;
}

export async function loadPublicPlans(): Promise<SubscriptionPlanConfig[]> {
  if (!isCloudModeEnabled()) {
    return getOfflineAdminState()
      .plans.filter((p) => p.isPublic && !p.isArchived)
      .map((p, idx) => {
        const fallback = SAAS_PLANS.find((s) => s.planId === p.name);
        const hasPrice = p.basePrice > 0 || p.annualPriceUsd > 0;
        const customPricing = !hasPrice && Boolean(fallback?.customPricing);
        const annualOnly = p.annualOnly;
        return {
          planId: p.name,
          name: p.displayName,
          description: p.description ?? '',
          monthlyPriceUsd: annualOnly || customPricing ? 0 : p.basePrice,
          annualPriceUsd: customPricing ? 0 : p.annualPriceUsd,
          annualOnly,
          oneTimeOnly: Boolean(fallback?.oneTimeOnly),
          customPricing,
          creditableDays: fallback?.creditableDays,
          maxUsers: p.maxUsers,
          currency: 'USD' as const,
          monthlyQuota: p.classificationLimit,
          features: p.features,
          paymentInstructions: fallback?.paymentInstructions ?? DEFAULT_PAYMENT_INSTRUCTIONS,
          published: true,
          sortOrder: buildSortOrder(p.name, idx, { isCustomPricing: customPricing }),
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  const cached = globalForPublicPlans.__tariffosPublicPlansCache;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.plans;
  }
  if (globalForPublicPlans.__tariffosPublicPlansInFlight) {
    return globalForPublicPlans.__tariffosPublicPlansInFlight;
  }

  let fetchPromise: Promise<SubscriptionPlanConfig[]> | null = null;
  fetchPromise = (async (): Promise<SubscriptionPlanConfig[]> => {
    try {
      const rows = await prisma.plan.findMany({
        orderBy: { basePrice: 'asc' },
        include: { _count: { select: { tenants: true } } },
      });
      const mapped: SubscriptionPlanConfig[] = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const meta = extractPlanFeaturesMeta(row.features);
        if (meta.internalOnly || isInternalTariffosPlanSlug(row.name)) continue;
        if (!meta.isPublic || meta.isArchived) continue;
        if (LEGACY_HIDDEN_SLUGS.has(row.name) && !isExplicitlyPublicInJson(row.features)) {
          continue;
        }
        const usedSeats = (row as { _count?: { tenants?: number } })._count?.tenants ?? 0;
        const maxTrialSeats = meta.maxTrialSeats;
        const remainingTrialSeats =
          maxTrialSeats !== undefined ? Math.max(0, maxTrialSeats - usedSeats) : undefined;
        if (maxTrialSeats !== undefined && remainingTrialSeats === 0) {
          continue;
        }
        const fallback = SAAS_PLANS.find((p) => p.planId === row.name);
        const hasDbPrice = row.basePrice > 0 || (meta.annualPriceUsd ?? 0) > 0;
        const customPricing = meta.customPricing || (!hasDbPrice && Boolean(fallback?.customPricing));
        const annualOnly = !customPricing && (meta.annualOnly || Boolean(fallback?.annualOnly));
        const oneTimeOnly = meta.oneTimeOnly || Boolean(fallback?.oneTimeOnly);
        mapped.push({
          planId: row.name,
          name: meta.displayName ?? fallback?.name ?? row.name,
          description: row.description ?? fallback?.description ?? '',
          monthlyPriceUsd: annualOnly || customPricing ? 0 : row.basePrice,
          annualPriceUsd: customPricing
            ? 0
            : (meta.annualPriceUsd ??
              fallback?.annualPriceUsd ??
              (oneTimeOnly ? 0 : row.basePrice * 10)),
          annualOnly,
          oneTimeOnly,
          customPricing,
          allowBatch: meta.allowBatch,
          creditableDays: meta.creditableDays ?? fallback?.creditableDays,
          maxUsers: meta.maxUsers || fallback?.maxUsers || 1,
          ...(maxTrialSeats !== undefined ? { maxTrialSeats, remainingTrialSeats } : {}),
          currency: 'USD',
          monthlyQuota: row.classificationLimit,
          features: meta.items.length > 0 ? meta.items : [...(fallback?.features ?? [])],
          paymentInstructions: fallback?.paymentInstructions ?? DEFAULT_PAYMENT_INSTRUCTIONS,
          published: true,
          sortOrder: buildSortOrder(row.name, i, {
            isCustomPricing: customPricing,
            metaSortOrder: meta.sortOrder,
          }),
        });
      }
      const sorted = mapped.length === 0 ? [...SAAS_PLANS] : mapped.sort((a, b) => a.sortOrder - b.sortOrder);
      if (globalForPublicPlans.__tariffosPublicPlansInFlight === fetchPromise) {
        globalForPublicPlans.__tariffosPublicPlansCache = {
          plans: sorted,
          expiresAt: Date.now() + PUBLIC_PLANS_CACHE_TTL_MS,
        };
      }
      return sorted;
    } catch (err: unknown) {
      console.warn('[loadPublicPlans] Falling back to static SAAS_PLANS:', err);
      return [...SAAS_PLANS];
    } finally {
      if (globalForPublicPlans.__tariffosPublicPlansInFlight === fetchPromise) {
        globalForPublicPlans.__tariffosPublicPlansInFlight = null;
      }
    }
  })();

  globalForPublicPlans.__tariffosPublicPlansInFlight = fetchPromise;
  return fetchPromise;
}
