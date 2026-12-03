import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  planFindUnique: vi.fn<() => Promise<unknown>>(),
  planCreate: vi.fn<(args: { data: Record<string, unknown> }) => Promise<unknown>>(),
  planUpdate: vi.fn<(args: { data: Record<string, unknown> }) => Promise<unknown>>(),
  waitlistLeadFindUnique: vi.fn<() => Promise<unknown>>(),
  waitlistLeadUpdate: vi.fn<() => Promise<unknown>>(),
  recordAdminAudit: vi.fn<() => Promise<void>>(),
}));

vi.mock('@tariffos/database', () => ({
  prisma: {
    plan: {
      findMany: vi.fn<() => Promise<unknown[]>>(),
      findUnique: mocks.planFindUnique,
      create: mocks.planCreate,
      update: mocks.planUpdate,
    },
    waitlistLead: {
      findMany: vi.fn<() => Promise<unknown[]>>(),
      findUnique: mocks.waitlistLeadFindUnique,
      update: mocks.waitlistLeadUpdate,
    },
    adminAuditLog: {
      create: vi.fn<() => Promise<unknown>>(),
      findMany: vi.fn<() => Promise<unknown[]>>(),
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        plan: { create: mocks.planCreate, update: mocks.planUpdate },
        waitlistLead: { update: mocks.waitlistLeadUpdate },
      }),
  },
  recordAdminAudit: mocks.recordAdminAudit,
}));

import { getOfflineAdminState, resetOfflineAdminState } from '@/lib/admin/offline-store';
import type { PlatformAdminContext } from '@/lib/admin/admin-session';
import { createInMemoryAdminStore, createPrismaAdminStore } from './index';

const ACTOR: PlatformAdminContext = {
  userId: 'adm-test-1',
  userEmail: 'admin@tariffos.app',
  role: 'super_admin',
};

describe('AdminStore seam (InMemory + Prisma)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    resetOfflineAdminState();
  });

  it('writes mandatory audit entries across InMemoryAdminStore mutations and rejects conflicts/missing rows', async () => {
    const store = createInMemoryAdminStore();
    expect(store.mode).toBe('offline');
    const initialAuditCount = getOfflineAdminState().auditLogs.length;

    const created = await store.createPlan(
      {
        name: 'custom-vip',
        displayName: 'Custom VIP',
        basePrice: 500,
        annualOnly: false,
        classificationLimit: 2000,
        maxTokens: 2_000_000,
        maxUsers: 10,
        overagePrice: 0.2,
        allowOverage: true,
        isPublic: false,
        features: ['Prioridad 24/7'],
      },
      ACTOR,
    );
    expect(created.ok).toBe(true);

    const dup = await store.createPlan(
      {
        name: 'custom-vip',
        displayName: 'Custom VIP Dup',
        basePrice: 600,
        annualOnly: false,
        classificationLimit: 2000,
        maxTokens: 2_000_000,
        maxUsers: 10,
        overagePrice: 0.2,
        allowOverage: true,
        isPublic: false,
        features: [],
      },
      ACTOR,
    );
    expect(dup).toEqual({ ok: false, status: 409, error: 'Ya existe un plan con ese identificador.' });

    const missingLead = await store.updateLead('missing-id', { status: 'CONTACTED' }, ACTOR);
    expect(missingLead).toEqual({ ok: false, status: 404, error: 'Lead not found' });

    await store.recordAuditEvent(
      {
        actor: ACTOR,
        action: 'settings.llm_updated',
        targetType: 'system_setting',
        targetId: 'ai.runtime_config',
        reason: 'Test seam',
      },
    );

    const state = getOfflineAdminState();
    expect(state.auditLogs.length).toBe(initialAuditCount + 2);
    expect(state.auditLogs[0]?.action).toBe('settings.llm_updated');
    expect(state.auditLogs[1]?.action).toBe('plan.created');
  });

  it('preserves all Plan.features keys and records audit log in PrismaAdminStore', async () => {
    const store = createPrismaAdminStore();
    expect(store.mode).toBe('cloud');

    mocks.planFindUnique.mockResolvedValueOnce({
      id: 'pilot',
      name: 'pilot',
      description: 'Piloto inicial',
      basePrice: 150,
      classificationLimit: 250,
      maxClassifications: 250,
      maxTokens: 500_000,
      overagePrice: 0,
      allowOverage: false,
      features: {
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
      },
    });
    mocks.planUpdate.mockImplementationOnce(async ({ data }) => ({
      id: 'pilot',
      name: 'pilot',
      description: 'Piloto inicial',
      basePrice: 175,
      classificationLimit: 250,
      maxClassifications: 250,
      maxTokens: 500_000,
      overagePrice: 0,
      allowOverage: false,
      features: data.features,
      _count: { tenants: 3 },
    }));

    const res = await store.updatePlan('pilot', { basePrice: 175 }, ACTOR);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.basePrice).toBe(175);

    const writtenFeatures = mocks.planUpdate.mock.calls[0]?.[0]?.data?.features as Record<string, unknown>;
    expect(writtenFeatures.oneTimeOnly).toBe(true);
    expect(writtenFeatures.creditableDays).toBe(60);
    expect(writtenFeatures.sortOrder).toBe(1);
    expect(writtenFeatures.customFutureFlag).toBe(true);
    expect(mocks.recordAdminAudit).toHaveBeenCalledTimes(1);
  });
});
