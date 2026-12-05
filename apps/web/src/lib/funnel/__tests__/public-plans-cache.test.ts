import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  isCloudModeEnabled: vi.fn(() => true),
}));

vi.mock('@tariffos/database', () => ({
  prisma: { plan: { findMany: mocks.findMany } },
  isInternalTariffosPlanSlug: () => false,
}));

vi.mock('@/lib/runtime-config', () => ({
  isCloudModeEnabled: mocks.isCloudModeEnabled,
}));

import { invalidatePublicPlansCache, loadPublicPlans } from '../public-plans';

describe('loadPublicPlans TTL cache', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isCloudModeEnabled.mockReturnValue(true);
    invalidatePublicPlansCache();
  });

  afterEach(() => {
    invalidatePublicPlansCache();
  });

  it('caches DB plan rows across calls within TTL and refetches after invalidation', async () => {
    mocks.findMany.mockResolvedValue([
      {
        name: 'starter',
        description: 'Plan inicial',
        basePrice: 49,
        classificationLimit: 100,
        features: { isPublic: true, isArchived: false, displayName: 'Starter', items: ['100/mes'] },
      },
    ]);

    const first = await loadPublicPlans();
    const second = await loadPublicPlans();

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);

    invalidatePublicPlansCache();
    await loadPublicPlans();
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent in-flight DB queries into a single findMany call', async () => {
    mocks.findMany.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve([
                {
                  name: 'starter',
                  description: 'Plan inicial',
                  basePrice: 49,
                  classificationLimit: 100,
                  features: { isPublic: true, isArchived: false, displayName: 'Starter', items: ['100/mes'] },
                },
              ]),
            10,
          );
        }),
    );

    const [a, b] = await Promise.all([loadPublicPlans(), loadPublicPlans()]);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });

  it('exposes remainingTrialSeats when under cap and hides plan when maxTrialSeats is reached', async () => {
    mocks.findMany.mockResolvedValueOnce([
      {
        name: 'trial',
        description: 'Prueba gratis',
        basePrice: 0,
        classificationLimit: 10,
        features: { isPublic: true, isArchived: false, displayName: 'Prueba Gratis', maxTrialSeats: 20, items: ['10 clasif.'] },
        _count: { tenants: 14 },
      },
      {
        name: 'pilot',
        description: 'Piloto',
        basePrice: 150,
        classificationLimit: 250,
        features: { isPublic: true, isArchived: false, displayName: 'Piloto', items: ['250 clasif.'] },
        _count: { tenants: 3 },
      },
    ]);

    const open = await loadPublicPlans();
    const trialOpen = open.find((p) => p.planId === 'trial');
    expect(trialOpen?.maxTrialSeats).toBe(20);
    expect(trialOpen?.remainingTrialSeats).toBe(6);

    invalidatePublicPlansCache();
    mocks.findMany.mockResolvedValueOnce([
      {
        name: 'trial',
        description: 'Prueba gratis',
        basePrice: 0,
        classificationLimit: 10,
        features: { isPublic: true, isArchived: false, displayName: 'Prueba Gratis', maxTrialSeats: 20, items: ['10 clasif.'] },
        _count: { tenants: 20 },
      },
      {
        name: 'pilot',
        description: 'Piloto',
        basePrice: 150,
        classificationLimit: 250,
        features: { isPublic: true, isArchived: false, displayName: 'Piloto', items: ['250 clasif.'] },
        _count: { tenants: 3 },
      },
    ]);

    const full = await loadPublicPlans();
    expect(full.find((p) => p.planId === 'trial')).toBeUndefined();
    expect(full.find((p) => p.planId === 'pilot')).toBeDefined();
  });

  it('returns empty array when DB catalog exists but all public plans are excluded by seat cap', async () => {
    mocks.findMany.mockResolvedValueOnce([
      {
        name: 'trial',
        description: 'Prueba gratis',
        basePrice: 0,
        classificationLimit: 10,
        features: { isPublic: true, isArchived: false, displayName: 'Prueba Gratis', maxTrialSeats: 1, items: ['10 clasif.'] },
        _count: { tenants: 1 },
      },
    ]);

    const plans = await loadPublicPlans();
    expect(plans).toEqual([]);
  });
});
