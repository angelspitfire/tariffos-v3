import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  planFindUnique: vi.fn<() => Promise<unknown>>(),
  platformAdminFindUnique: vi.fn<() => Promise<unknown>>(),
  tenantFindUnique: vi.fn<() => Promise<unknown>>(),
  tenantCreate: vi.fn<() => Promise<unknown>>(),
  tenantUpdate: vi.fn<() => Promise<unknown>>(),
  userProfileUpsert: vi.fn<() => Promise<unknown>>(),
  waitlistLeadUpdate: vi.fn<() => Promise<unknown>>(),
  invitationUpdateMany: vi.fn<() => Promise<unknown>>(),
  membershipFindUnique: vi.fn<() => Promise<unknown>>(),
  membershipDelete: vi.fn<() => Promise<unknown>>(),
  membershipCount: vi.fn<() => Promise<number>>(),
  recordAdminAudit: vi.fn<() => Promise<void>>(),
}));

vi.mock('@tariffos/runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tariffos/runtime')>();
  return {
    ...actual,
    createSupabaseAdminClient: () => ({
      auth: {
        admin: {
          inviteUserByEmail: vi.fn(async () => ({ data: { user: { id: 'usr-cloud-1' } }, error: null })),
          createUser: vi.fn(),
          listUsers: vi.fn(),
          updateUserById: vi.fn(),
        },
      },
    }),
  };
});

vi.mock('@tariffos/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tariffos/database')>();
  return {
    ...actual,
    prisma: {
      plan: { findUnique: mocks.planFindUnique },
      platformAdmin: { findUnique: mocks.platformAdminFindUnique },
      tenant: { findUnique: mocks.tenantFindUnique },
      membership: {
        findUnique: mocks.membershipFindUnique,
        count: mocks.membershipCount,
      },
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
        fn({
          tenant: { create: mocks.tenantCreate, update: mocks.tenantUpdate },
          userProfile: { upsert: mocks.userProfileUpsert },
          waitlistLead: { update: mocks.waitlistLeadUpdate },
          invitation: { updateMany: mocks.invitationUpdateMany },
          membership: { delete: mocks.membershipDelete },
        }),
    },
    recordAdminAudit: mocks.recordAdminAudit,
  };
});

import { getOfflineAdminState, resetOfflineAdminState } from '@/lib/admin/offline-store';
import type { PlatformAdminContext } from '@/lib/admin/admin-session';
import { createInMemoryAdminStore, createPrismaAdminStore } from './index';

const ACTOR: PlatformAdminContext = {
  userId: 'adm-1',
  userEmail: 'adm@tariffos.app',
  role: 'super_admin',
};

describe('AdminStore tenant lifecycle handlers', () => {
  afterEach(() => {
    vi.clearAllMocks();
    resetOfflineAdminState();
  });

  it('supports list, patch, onboard, deactivate, reactivate, and offboardMember in InMemoryAdminStore with audit logs', async () => {
    const store = createInMemoryAdminStore();

    const onboarded = await store.onboardTenant(
      {
        companyName: 'Aduanas del Sur C.A.',
        countryCode: 'VE',
        ownerName: 'Pedro Díaz',
        ownerEmail: 'pedro@aduanassur.ve',
        planId: 'pro',
        billingStatus: 'ACTIVE',
        sendInviteEmail: true,
      },
      ACTOR,
      'https://app.tariffos.com',
    );
    expect(onboarded.ok).toBe(true);
    if (!onboarded.ok) return;
    const tenantId = onboarded.data.tenant.id;

    const filtered = await store.listTenants({ query: 'aduanas del sur' });
    expect(filtered.some((t) => t.id === tenantId)).toBe(true);

    const detail = await store.getTenantDetail(tenantId);
    expect(detail?.id).toBe(tenantId);

    const patched = await store.patchTenant(tenantId, { billingLimit: 900, reason: 'Ajuste VIP' }, ACTOR);
    expect(patched.ok).toBe(true);

    const deactivated = await store.deactivateTenant(
      tenantId,
      { reason: 'Suspensión temporal', revokePendingInvites: true, banSoleMembers: false },
      ACTOR,
    );
    expect(deactivated.ok).toBe(true);

    const reactivated = await store.reactivateTenant(tenantId, { reason: 'Pago regularizado', unbanMembers: false }, ACTOR);
    expect(reactivated.ok).toBe(true);

    const state = getOfflineAdminState();
    const targetTenant = state.tenants.find((t) => t.id === tenantId);
    const ownerUserId = targetTenant?.members[0]?.userId ?? '';
    const offboarded = await store.offboardMember(tenantId, ownerUserId, { reason: 'Cierre usuario', banAuthAccount: false }, ACTOR);
    expect(offboarded.ok).toBe(true);

    expect(state.auditLogs.slice(0, 5).map((l) => l.action)).toEqual([
      'user.offboarded',
      'tenant.reactivated',
      'tenant.deactivated',
      'tenant.updated',
      'tenant.onboarded',
    ]);
  });

  it('rejects non-admin users when onboarding to internal TariffOS plan in PrismaAdminStore', async () => {
    const store = createPrismaAdminStore();
    mocks.planFindUnique.mockResolvedValueOnce({
      id: 'tariffos_internal',
      name: 'tariffos_internal',
      classificationLimit: 999_999,
      allowOverage: true,
    });
    mocks.platformAdminFindUnique.mockResolvedValueOnce(null);

    const res = await store.onboardTenant(
      {
        companyName: 'Externo S.A.',
        countryCode: 'VE',
        ownerName: 'Externo',
        ownerEmail: 'externo@empresa.ve',
        planId: 'tariffos_internal',
        billingStatus: 'ACTIVE',
        sendInviteEmail: false,
      },
      ACTOR,
      'https://app.tariffos.com',
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
    expect(mocks.tenantCreate).not.toHaveBeenCalled();
  });
});
