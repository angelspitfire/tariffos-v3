import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn<() => Promise<unknown>>(),
  planFindUnique: vi.fn<() => Promise<unknown>>(),
  planUpdate: vi.fn<(args: { data: Record<string, unknown> }) => Promise<unknown>>(),
  recordAdminAudit: vi.fn<() => Promise<void>>(),
}));

vi.mock('@/lib/admin/http-helpers', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/lib/admin/http-helpers')>();
  return { ...orig, requireAdmin: mocks.requireAdmin };
});

vi.mock('@tariffos/database', () => ({
  prisma: {
    plan: {
      findUnique: mocks.planFindUnique,
      update: mocks.planUpdate,
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        plan: { update: mocks.planUpdate },
      }),
  },
  recordAdminAudit: mocks.recordAdminAudit,
}));

import { getOfflineAdminState, resetOfflineAdminState } from '@/lib/admin/offline-store';
import { PATCH } from './route';

describe('PATCH /api/admin/plans/[id]', () => {
  const originalCloud = process.env.NEXT_PUBLIC_CLOUD_MODE;
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  afterEach(() => {
    vi.clearAllMocks();
    resetOfflineAdminState();
    if (originalCloud === undefined) delete process.env.NEXT_PUBLIC_CLOUD_MODE;
    else process.env.NEXT_PUBLIC_CLOUD_MODE = originalCloud;
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  function enableCloudEnv() {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    mocks.requireAdmin.mockResolvedValue({
      ok: true,
      context: { userId: 'adm-1', userEmail: 'adm@tariffos.app', role: 'super_admin' },
    });
  }

  it('preserves all 15 known keys and unknown flags on pilot plan in cloud mode and returns AdminPlanRecord', async () => {
    enableCloudEnv();
    const existingFeatures = {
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
    };

    const existingRow = {
      id: 'pilot',
      name: 'pilot',
      description: 'Piloto inicial',
      basePrice: 150,
      classificationLimit: 250,
      maxClassifications: 250,
      maxTokens: 500_000,
      overagePrice: 0,
      allowOverage: false,
      features: existingFeatures,
    };
    mocks.planFindUnique.mockResolvedValue(existingRow);
    mocks.planUpdate.mockImplementation(async (args) => ({
      ...existingRow,
      ...args.data,
      _count: { tenants: 3 },
    }));

    const res = await PATCH(
      new Request('http://localhost/api/admin/plans/pilot', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isArchived: true, basePrice: 175 }),
      }),
      { params: Promise.resolve({ id: 'pilot' }) },
    );

    expect(res.status).toBe(200);
    const updateCall = mocks.planUpdate.mock.calls[0]?.[0];
    expect(updateCall?.data).toMatchObject({
      basePrice: 175,
      maxTokens: 500_000,
      overagePrice: 0,
      allowOverage: false,
    });
    expect(updateCall?.data.features).toMatchObject({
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
    });

    const body = (await res.json()) as {
      mode: string;
      plan: Record<string, unknown>;
    };
    expect(body.mode).toBe('cloud');
    expect(body.plan).toEqual({
      id: 'pilot',
      name: 'pilot',
      displayName: 'Piloto 60D',
      description: 'Piloto inicial',
      basePrice: 175,
      annualPriceUsd: 150,
      annualOnly: false,
      classificationLimit: 250,
      maxTokens: 500_000,
      maxUsers: 2,
      overagePrice: 0,
      allowOverage: false,
      isPublic: true,
      isArchived: true,
      maxTrialSeats: null,
      features: ['250 clasificaciones'],
      tenantCount: 3,
    });
  });

  it('preserves enterprise flags when updating only description in cloud mode', async () => {
    enableCloudEnv();
    const existingRow = {
      id: 'enterprise',
      name: 'enterprise',
      description: 'Plan corporativo',
      basePrice: 1200,
      classificationLimit: 5000,
      maxClassifications: 5000,
      maxTokens: 10_000_000,
      overagePrice: 0.1,
      allowOverage: true,
      features: {
        displayName: 'Enterprise',
        monthlyPriceUsd: 1200,
        annualPriceUsd: 12000,
        annualOnly: true,
        oneTimeOnly: false,
        customPricing: true,
        allowBatch: true,
        unlimited: true,
        internalOnly: true,
        maxUsers: 25,
        sortOrder: 4,
        isPublic: false,
        isArchived: false,
        items: ['Clasificación ilimitada'],
      },
    };
    mocks.planFindUnique.mockResolvedValue(existingRow);
    mocks.planUpdate.mockImplementation(async (args) => ({
      ...existingRow,
      ...args.data,
      _count: { tenants: 1 },
    }));

    const res = await PATCH(
      new Request('http://localhost/api/admin/plans/enterprise', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: 'Custom' }),
      }),
      { params: Promise.resolve({ id: 'enterprise' }) },
    );

    expect(res.status).toBe(200);
    const updateCall = mocks.planUpdate.mock.calls[0]?.[0];
    expect(updateCall?.data).toMatchObject({
      basePrice: 1200,
      maxTokens: 10_000_000,
      overagePrice: 0.1,
      allowOverage: true,
    });
    expect(updateCall?.data.features).toMatchObject({
      customPricing: true,
      unlimited: true,
      internalOnly: true,
      sortOrder: 4,
      annualOnly: true,
      isPublic: false,
    });
  });

  it('updates plan and records audit in offline mode, returning 404 when missing and 403 when forbidden', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    mocks.requireAdmin.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: 'Insufficient permissions' }, { status: 403 }),
    });

    const forbiddenRes = await PATCH(
      new Request('http://localhost/api/admin/plans/pro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basePrice: 310 }),
      }),
      { params: Promise.resolve({ id: 'pro' }) },
    );
    expect(forbiddenRes.status).toBe(403);

    mocks.requireAdmin.mockResolvedValue({
      ok: true,
      context: { userId: 'adm-1', userEmail: 'adm@tariffos.app', role: 'super_admin' },
    });

    const missingRes = await PATCH(
      new Request('http://localhost/api/admin/plans/does-not-exist', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basePrice: 310 }),
      }),
      { params: Promise.resolve({ id: 'does-not-exist' }) },
    );
    expect(missingRes.status).toBe(404);

    const okRes = await PATCH(
      new Request('http://localhost/api/admin/plans/pro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basePrice: 310, isArchived: true }),
      }),
      { params: Promise.resolve({ id: 'pro' }) },
    );
    expect(okRes.status).toBe(200);
    const state = getOfflineAdminState();
    const proPlan = state.plans.find((p) => p.id === 'pro');
    expect(proPlan?.basePrice).toBe(310);
    expect(proPlan?.isArchived).toBe(true);
    expect(state.auditLogs.some((a) => a.action === 'plan.updated' && a.targetId === 'pro')).toBe(true);
  });
});
