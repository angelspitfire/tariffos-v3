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
});
