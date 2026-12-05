import { describe, expect, it } from 'vitest';
import {
  mapCloudPlanRow,
  mergePlanFeaturesJson,
  parsePlanFeatures,
} from './plan-features-codec';

describe('plan-features-codec', () => {
  it('parses all 14 read keys with defaults when input is null, undefined, or an array', () => {
    const expectedDefaults = {
      displayName: undefined,
      annualPriceUsd: undefined,
      annualOnly: false,
      oneTimeOnly: false,
      customPricing: false,
      allowBatch: true,
      unlimited: false,
      internalOnly: false,
      creditableDays: undefined,
      maxUsers: 1,
      sortOrder: undefined,
      isPublic: true,
      isArchived: false,
      items: [],
    };

    expect(parsePlanFeatures(null)).toEqual(expectedDefaults);
    expect(parsePlanFeatures(undefined)).toEqual(expectedDefaults);
    expect(parsePlanFeatures(['invalid'])).toEqual(expectedDefaults);
  });

  it('extracts all 14 known read fields from an existing Plan.features JSON object', () => {
    const parsed = parsePlanFeatures({
      displayName: 'Piloto 60D',
      annualPriceUsd: 150,
      annualOnly: false,
      oneTimeOnly: true,
      customPricing: false,
      allowBatch: false,
      unlimited: false,
      internalOnly: false,
      creditableDays: 60,
      maxUsers: 2,
      sortOrder: 1,
      isPublic: true,
      isArchived: false,
      items: ['250 clasificaciones', 123, '100% acreditable'],
    });

    expect(parsed).toEqual({
      displayName: 'Piloto 60D',
      annualPriceUsd: 150,
      annualOnly: false,
      oneTimeOnly: true,
      customPricing: false,
      allowBatch: false,
      unlimited: false,
      internalOnly: false,
      creditableDays: 60,
      maxUsers: 2,
      sortOrder: 1,
      isPublic: true,
      isArchived: false,
      items: ['250 clasificaciones', '100% acreditable'],
    });
  });

  it('preserves all 15 known keys and unknown future keys without deleting metadata on merge', () => {
    const existing = {
      displayName: 'Piloto 60D',
      monthlyPriceUsd: 150,
      annualPriceUsd: 150,
      annualOnly: false,
      oneTimeOnly: true,
      customPricing: false,
      allowBatch: false,
      unlimited: false,
      internalOnly: false,
      creditableDays: 60,
      maxUsers: 2,
      sortOrder: 1,
      isPublic: true,
      isArchived: false,
      items: ['250 clasificaciones'],
      customFutureFlag: true,
      nestedMeta: { tier: 'vip' },
    };

    const merged = mergePlanFeaturesJson(
      existing,
      { isArchived: true, monthlyPriceUsd: 175 },
      { name: 'pilot', basePrice: 175 },
    );

    expect(merged).toMatchObject({
      displayName: 'Piloto 60D',
      monthlyPriceUsd: 175,
      annualPriceUsd: 150,
      annualOnly: false,
      oneTimeOnly: true,
      customPricing: false,
      allowBatch: false,
      unlimited: false,
      internalOnly: false,
      creditableDays: 60,
      maxUsers: 2,
      sortOrder: 1,
      isPublic: true,
      isArchived: true,
      items: ['250 clasificaciones'],
      customFutureFlag: true,
      nestedMeta: { tier: 'vip' },
    });
  });

  it('omits undefined optional keys when absent in both existing and patch', () => {
    const merged = mergePlanFeaturesJson(
      { displayName: 'Pro', allowBatch: true },
      { isPublic: false },
      { name: 'pro', basePrice: 299 },
    );

    expect('creditableDays' in merged).toBe(false);
    expect('sortOrder' in merged).toBe(false);
    expect(merged.monthlyPriceUsd).toBe(299);
    expect(merged.annualPriceUsd).toBe(2990);
    expect(merged.isPublic).toBe(false);
  });

  it('maps a Prisma Plan row into a normalized AdminPlanRecord', () => {
    const mapped = mapCloudPlanRow({
      id: 'plan-pilot',
      name: 'pilot',
      description: 'Plan piloto',
      basePrice: 150,
      classificationLimit: 250,
      maxTokens: 500_000,
      overagePrice: 0,
      allowOverage: false,
      features: {
        displayName: 'Piloto 60D',
        annualPriceUsd: 150,
        isArchived: true,
        items: ['250 clasificaciones'],
      },
      _count: { tenants: 4 },
    });

    expect(mapped).toEqual({
      id: 'plan-pilot',
      name: 'pilot',
      displayName: 'Piloto 60D',
      description: 'Plan piloto',
      basePrice: 150,
      annualPriceUsd: 150,
      annualOnly: false,
      classificationLimit: 250,
      maxTokens: 500_000,
      maxUsers: 1,
      overagePrice: 0,
      allowOverage: false,
      isPublic: true,
      isArchived: true,
      maxTrialSeats: null,
      features: ['250 clasificaciones'],
      tenantCount: 4,
    });
  });

  it('persists and clears maxTrialSeats in plan features JSON', () => {
    const withCap = mergePlanFeaturesJson(
      { displayName: 'Prueba Gratis' },
      { maxTrialSeats: 25 },
      { name: 'trial', basePrice: 0 },
    );
    expect(withCap.maxTrialSeats).toBe(25);
    expect(parsePlanFeatures(withCap).maxTrialSeats).toBe(25);

    const cleared = mergePlanFeaturesJson(
      withCap,
      { maxTrialSeats: null },
      { name: 'trial', basePrice: 0 },
    );
    expect('maxTrialSeats' in cleared).toBe(false);
    expect(parsePlanFeatures(cleared).maxTrialSeats).toBeUndefined();
  });
});
