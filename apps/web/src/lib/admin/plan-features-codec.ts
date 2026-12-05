import type { AdminPlanRecord } from '@tariffos/shared-types';

export interface PlanFeaturesMeta {
  displayName?: string;
  annualPriceUsd?: number;
  annualOnly: boolean;
  oneTimeOnly: boolean;
  customPricing: boolean;
  allowBatch: boolean;
  unlimited: boolean;
  internalOnly: boolean;
  creditableDays?: number;
  maxUsers: number;
  maxTrialSeats?: number;
  sortOrder?: number;
  isPublic: boolean;
  isArchived: boolean;
  items: string[];
}

export interface PlanFeaturesPatch {
  displayName?: string;
  monthlyPriceUsd?: number;
  annualPriceUsd?: number;
  annualOnly?: boolean;
  oneTimeOnly?: boolean;
  customPricing?: boolean;
  allowBatch?: boolean;
  unlimited?: boolean;
  internalOnly?: boolean;
  creditableDays?: number;
  maxUsers?: number;
  maxTrialSeats?: number | null;
  sortOrder?: number;
  isPublic?: boolean;
  isArchived?: boolean;
  items?: string[];
}

export interface CloudPlanRow {
  id: string;
  name: string;
  description: string | null;
  basePrice: number;
  classificationLimit: number;
  maxTokens: number;
  overagePrice: number;
  allowOverage: boolean;
  features: unknown;
  _count?: { tenants: number };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Parses known metadata keys from `Plan.features` JSON with backward-compatible defaults. */
export function parsePlanFeatures(features: unknown): PlanFeaturesMeta {
  if (!isPlainRecord(features)) {
    return {
      annualOnly: false,
      oneTimeOnly: false,
      customPricing: false,
      allowBatch: true,
      unlimited: false,
      internalOnly: false,
      maxUsers: 1,
      sortOrder: undefined,
      isPublic: true,
      isArchived: false,
      items: [],
    };
  }
  const items = Array.isArray(features.items)
    ? features.items.filter((v): v is string => typeof v === 'string')
    : [];
  return {
    displayName: typeof features.displayName === 'string' ? features.displayName : undefined,
    annualPriceUsd: typeof features.annualPriceUsd === 'number' ? features.annualPriceUsd : undefined,
    annualOnly: Boolean(features.annualOnly),
    oneTimeOnly: Boolean(features.oneTimeOnly),
    customPricing: Boolean(features.customPricing),
    allowBatch: features.allowBatch === undefined ? true : Boolean(features.allowBatch),
    unlimited: Boolean(features.unlimited),
    internalOnly: Boolean(features.internalOnly),
    creditableDays: typeof features.creditableDays === 'number' ? features.creditableDays : undefined,
    maxUsers: typeof features.maxUsers === 'number' && features.maxUsers > 0 ? features.maxUsers : 1,
    maxTrialSeats:
      typeof features.maxTrialSeats === 'number' && features.maxTrialSeats > 0
        ? Math.floor(features.maxTrialSeats)
        : undefined,
    sortOrder: typeof features.sortOrder === 'number' ? features.sortOrder : undefined,
    isPublic: features.isPublic === undefined ? true : Boolean(features.isPublic),
    isArchived: Boolean(features.isArchived),
    items,
  };
}

/**
 * Merges a partial plan update into an existing `Plan.features` JSON object,
 * preserving all 15 known keys and any unknown/future properties.
 */
export function mergePlanFeaturesJson(
  existingFeatures: unknown,
  patch: PlanFeaturesPatch,
  fallbacks: { name: string; basePrice: number },
): Record<string, unknown> {
  const base = isPlainRecord(existingFeatures) ? { ...existingFeatures } : {};
  const prev = parsePlanFeatures(existingFeatures);
  const creditableDays = patch.creditableDays ?? prev.creditableDays;
  const sortOrder = patch.sortOrder ?? prev.sortOrder;

  const merged: Record<string, unknown> = {
    ...base,
    displayName: patch.displayName ?? prev.displayName ?? fallbacks.name,
    monthlyPriceUsd: patch.monthlyPriceUsd ?? fallbacks.basePrice,
    annualPriceUsd: patch.annualPriceUsd ?? prev.annualPriceUsd ?? fallbacks.basePrice * 10,
    annualOnly: patch.annualOnly ?? prev.annualOnly,
    oneTimeOnly: patch.oneTimeOnly ?? prev.oneTimeOnly,
    customPricing: patch.customPricing ?? prev.customPricing,
    allowBatch: patch.allowBatch ?? prev.allowBatch,
    unlimited: patch.unlimited ?? prev.unlimited,
    internalOnly: patch.internalOnly ?? prev.internalOnly,
    maxUsers: patch.maxUsers ?? prev.maxUsers,
    isPublic: patch.isPublic ?? prev.isPublic,
    isArchived: patch.isArchived ?? prev.isArchived,
    items: patch.items ?? prev.items,
  };

  if (creditableDays !== undefined) {
    merged.creditableDays = creditableDays;
  }
  if (sortOrder !== undefined) {
    merged.sortOrder = sortOrder;
  }
  if (patch.maxTrialSeats === null) {
    delete merged.maxTrialSeats;
  } else {
    const resolvedMaxTrialSeats = patch.maxTrialSeats ?? prev.maxTrialSeats;
    if (resolvedMaxTrialSeats !== undefined) {
      merged.maxTrialSeats = resolvedMaxTrialSeats;
    }
  }

  return merged;
}

/** Maps a Prisma `Plan` row into the normalized `AdminPlanRecord` DTO. */
export function mapCloudPlanRow(row: CloudPlanRow): AdminPlanRecord {
  const meta = parsePlanFeatures(row.features);
  return {
    id: row.id,
    name: row.name,
    displayName: meta.displayName ?? row.name,
    description: row.description,
    basePrice: row.basePrice,
    annualPriceUsd: meta.annualPriceUsd ?? row.basePrice * 10,
    annualOnly: meta.annualOnly,
    classificationLimit: row.classificationLimit,
    maxTokens: row.maxTokens,
    maxUsers: meta.maxUsers,
    overagePrice: row.overagePrice,
    allowOverage: row.allowOverage,
    isPublic: meta.isPublic,
    isArchived: meta.isArchived,
    maxTrialSeats: meta.maxTrialSeats ?? null,
    features: meta.items,
    tenantCount: row._count?.tenants ?? 0,
  };
}
