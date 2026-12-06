import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  platformAdminFindUnique: vi.fn(),
  userProfileUpsert: vi.fn(),
  membershipFindFirst: vi.fn(),
  planFindUnique: vi.fn(),
  planUpsert: vi.fn(),
  tenantUpdate: vi.fn(),
  tenantCreate: vi.fn(),
  tenantCount: vi.fn(),
  membershipCreate: vi.fn(),
  countryFindUnique: vi.fn(),
  queryRaw: vi.fn(),
  invalidatePublicPlansCache: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
}));

vi.mock('@/lib/funnel/public-plans', () => ({
  invalidatePublicPlansCache: mocks.invalidatePublicPlansCache,
}));

vi.mock('@tariffos/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tariffos/database')>();
  const mockClient = {
    platformAdmin: { findUnique: mocks.platformAdminFindUnique },
    userProfile: { upsert: mocks.userProfileUpsert },
    membership: { findFirst: mocks.membershipFindFirst, create: mocks.membershipCreate },
    plan: { findUnique: mocks.planFindUnique, upsert: mocks.planUpsert },
    tenant: { update: mocks.tenantUpdate, create: mocks.tenantCreate, count: mocks.tenantCount },
    country: { findUnique: mocks.countryFindUnique },
    $queryRaw: mocks.queryRaw,
    $transaction: async <T,>(fn: (tx: unknown) => Promise<T>) => fn(mockClient),
  };
  return {
    ...actual,
    prisma: mockClient,
    db: {
      forSystem: () => mockClient,
      forTenant: () => mockClient,
    },
  };
});

import { POST } from './route';

describe('POST /api/onboarding', () => {
  const originalCloudMode = process.env.NEXT_PUBLIC_CLOUD_MODE;
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  afterEach(() => {
    vi.clearAllMocks();
    if (originalCloudMode === undefined) delete process.env.NEXT_PUBLIC_CLOUD_MODE;
    else process.env.NEXT_PUBLIC_CLOUD_MODE = originalCloudMode;
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  it('returns 400 on invalid onboarding payload', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'A' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('returns mock success in offline mode', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'María González',
        companyName: 'Aduanas del Caribe C.A.',
        brokerLicense: 'SENIAT-4821',
        taxId: 'J-40123456-7',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; mode: string; tenant: { name: string } };
    expect(body.ok).toBe(true);
    expect(body.mode).toBe('offline');
    expect(body.tenant.name).toBe('Aduanas del Caribe C.A.');
  });

  it('persists UserProfile and Tenant updates in cloud mode', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-9', email: 'maria@caribe.ve' });
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-9', fullName: 'María González' });
    mocks.membershipFindFirst.mockResolvedValue({ tenantId: 'ten-9', role: 'OWNER' });
    mocks.tenantUpdate.mockResolvedValue({ id: 'ten-9', name: 'Aduanas del Caribe C.A.', isOnboarded: true });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'María González',
        companyName: 'Aduanas del Caribe C.A.',
        brokerLicense: 'SENIAT-4821',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mocks.userProfileUpsert).toHaveBeenCalledTimes(1);
    expect(mocks.tenantUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ten-9' },
        data: expect.objectContaining({ name: 'Aduanas del Caribe C.A.', isOnboarded: true }),
      }),
    );
  });

  it('creates new cloud tenant locked as PAST_DUE with billingLimit 0 and selected plan', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-new', email: 'nuevo@agencia.ve' });
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-new', fullName: 'Carlos Pérez' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue({ id: 'plan-pilot-id', name: 'pilot' });
    mocks.tenantCreate.mockResolvedValue({
      id: 'ten-new',
      name: 'Agencia Puerto C.A.',
      billingStatus: 'PAST_DUE',
      billingLimit: 0,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Carlos Pérez',
        companyName: 'Agencia Puerto C.A.',
        selectedPlanId: 'pilot',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { skipPaymentActivation: boolean };
    expect(body.skipPaymentActivation).toBe(false);
    expect(mocks.tenantCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          planId: 'plan-pilot-id',
          billingStatus: 'PAST_DUE',
          billingLimit: 0,
          allowOverage: false,
        }),
      }),
    );
  });

  it('creates and assigns exclusive unlimited tariffos_internal plan when super_admin onboards, and blocks non-admins from claiming it', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({
      id: 'usr-admin',
      email: 'angel.alberto.fernandez@gmail.com',
    });
    mocks.platformAdminFindUnique.mockResolvedValue({
      role: 'super_admin',
      isActive: true,
    });
    mocks.userProfileUpsert.mockResolvedValue({
      id: 'usr-admin',
      fullName: 'Angel Fernandez',
      role: 'super_admin',
    });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planUpsert.mockResolvedValue({
      id: 'plan-tariffos-internal',
      name: 'tariffos_internal',
      classificationLimit: 1_000_000_000,
      allowOverage: true,
    });
    mocks.tenantCreate.mockResolvedValue({
      id: 'ten-admin',
      name: 'TariffOS',
      billingStatus: 'ACTIVE',
      billingLimit: 1_000_000_000,
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Angel Fernandez',
        companyName: 'TariffOS',
        selectedPlanId: 'pilot',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { skipPaymentActivation: boolean };
    expect(body.skipPaymentActivation).toBe(true);
    expect(mocks.planUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { name: 'tariffos_internal' } }),
    );
    expect(mocks.tenantCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          planId: 'plan-tariffos-internal',
          billingStatus: 'ACTIVE',
          billingLimit: 1_000_000_000,
          allowOverage: true,
        }),
      }),
    );

    // Non-admin trying to request tariffos_internal must NOT get it
    vi.clearAllMocks();
    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-ext', email: 'cliente@externo.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-ext', role: 'user' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue({ id: 'plan-pilot-id', name: 'pilot' });
    mocks.tenantCreate.mockResolvedValue({
      id: 'ten-ext',
      billingStatus: 'PAST_DUE',
      billingLimit: 0,
    });

    const spoofReq = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Cliente Externo',
        companyName: 'Importadora Sur',
        selectedPlanId: 'tariffos_internal',
      }),
    });
    const spoofRes = await POST(spoofReq);
    expect(spoofRes.status).toBe(200);
    expect(mocks.planFindUnique).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { name: 'tariffos_internal' } }),
    );
    expect(mocks.planUpsert).not.toHaveBeenCalled();
  });

  it('falls back to VE countryCode in cloud onboarding when requested country is not seeded', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-eu', email: 'eu@agencia.com' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-eu', fullName: 'Ana EU' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.countryFindUnique.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue({ id: 'plan-pilot-id', name: 'pilot' });
    mocks.tenantCreate.mockResolvedValue({
      id: 'ten-eu',
      name: 'Agencia EU',
      countryCode: 'VE',
      billingStatus: 'PAST_DUE',
      billingLimit: 0,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ana EU',
        companyName: 'Agencia EU',
        countryCode: 'OM',
        selectedPlanId: 'pilot',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mocks.tenantCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ countryCode: 'VE' }),
      }),
    );
  });

  it('updates planId, taxId, and defaultCustomsOffice when existing PAST_DUE membership re-submits onboarding', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-pd', email: 'pd@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-pd', fullName: 'Luis Mora' });
    mocks.membershipFindFirst.mockResolvedValue({
      tenantId: 'ten-pd',
      tenant: { billingStatus: 'PAST_DUE', planId: 'plan-pilot-id' },
    });
    mocks.planFindUnique.mockResolvedValue({ id: 'plan-agencia-id', classificationLimit: 1000 });
    mocks.tenantUpdate.mockResolvedValue({
      id: 'ten-pd',
      name: 'Mora Aduanas C.A.',
      planId: 'plan-agencia-id',
      billingStatus: 'PAST_DUE',
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Luis Mora',
        companyName: 'Mora Aduanas C.A.',
        taxId: 'J-40998877-1',
        defaultCustomsOffice: '5003 - PUERTO CABELLO',
        selectedPlanId: 'agencia',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mocks.userProfileUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          defaultCustomsOffice: '5003 - PUERTO CABELLO',
        }),
      }),
    );
    expect(mocks.tenantUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ten-pd' },
        data: expect.objectContaining({
          taxId: 'J-40998877-1',
          planId: 'plan-agencia-id',
        }),
      }),
    );
  });

  it('does not overwrite planId for non-admin ACTIVE existing membership', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-act', email: 'act@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-act', fullName: 'Ana Activa' });
    mocks.membershipFindFirst.mockResolvedValue({
      tenantId: 'ten-act',
      tenant: { billingStatus: 'ACTIVE', planId: 'plan-agencia-id' },
    });
    mocks.tenantUpdate.mockResolvedValue({
      id: 'ten-act',
      name: 'Activa C.A.',
      planId: 'plan-agencia-id',
      billingStatus: 'ACTIVE',
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ana Activa',
        companyName: 'Activa C.A.',
        selectedPlanId: 'pilot',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const updateArg = mocks.tenantUpdate.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(updateArg.data.planId).toBeUndefined();
  });

  it('creates new cloud tenant in TRIALING mode with 10-classification limit and skipPaymentActivation when trial plan is selected', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-trial', email: 'trial@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-trial', fullName: 'Luis Prueba' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue(null);
    mocks.tenantCreate.mockResolvedValue({
      id: 'ten-trial',
      name: 'Prueba C.A.',
      billingStatus: 'TRIALING',
      billingLimit: 10,
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Luis Prueba',
        companyName: 'Prueba C.A.',
        selectedPlanId: 'trial',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { skipPaymentActivation: boolean; tenant: { billingStatus: string } };
    expect(body.skipPaymentActivation).toBe(true);
    expect(mocks.tenantCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          billingStatus: 'TRIALING',
          billingLimit: 10,
          allowOverage: false,
        }),
      }),
    );
  });

  it('returns 409 when trial global seats are exhausted', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-full', email: 'full@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-full', fullName: 'Pedro Tope' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue({
      id: 'plan-trial-id',
      classificationLimit: 10,
      features: { isPublic: true, maxTrialSeats: 20 },
      _count: { tenants: 20 },
    });
    mocks.tenantCount.mockResolvedValue(20);

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Pedro Tope',
        companyName: 'Tope C.A.',
        selectedPlanId: 'trial',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    expect(mocks.tenantCreate).not.toHaveBeenCalled();
    expect(mocks.invalidatePublicPlansCache).toHaveBeenCalledTimes(1);
  });

  it('invalidates public plans cache after attaching a tenant to a capped plan and locks seats inside transaction', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-seat', email: 'seat@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-seat', fullName: 'Ana Cupo' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue({
      id: 'plan-trial-id',
      classificationLimit: 10,
      features: { isPublic: true, maxTrialSeats: 20 },
      _count: { tenants: 19 },
    });
    mocks.tenantCount.mockResolvedValue(19);
    mocks.tenantCreate.mockResolvedValue({
      id: 'ten-seat',
      name: 'Cupo C.A.',
      planId: 'plan-trial-id',
      billingStatus: 'TRIALING',
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ana Cupo',
        companyName: 'Cupo C.A.',
        selectedPlanId: 'trial',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
    expect(mocks.tenantCount).toHaveBeenCalledWith({ where: { planId: 'plan-trial-id' } });
    expect(mocks.invalidatePublicPlansCache).toHaveBeenCalledTimes(1);
  });

  it('rejects concurrent final-seat claims when in-transaction count reaches maxTrialSeats even on non-trial capped plans', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-race', email: 'race@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-race', fullName: 'Luis Race' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue({
      id: 'plan-promo-id',
      classificationLimit: 100,
      features: { isPublic: true, maxTrialSeats: 5 },
      _count: { tenants: 4 },
    });
    mocks.tenantCount.mockResolvedValue(5);

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Luis Race',
        companyName: 'Race C.A.',
        selectedPlanId: 'promo',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    expect(mocks.tenantCreate).not.toHaveBeenCalled();
    expect(mocks.invalidatePublicPlansCache).toHaveBeenCalledTimes(1);
  });

  it('grants 3 courtesy classifications (TRIALING, limit 3) when courtesyStarter is true on paid plan onboarding', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-courtesy', email: 'courtesy@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-courtesy', fullName: 'Carla Cortesía' });
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.planFindUnique.mockResolvedValue({ id: 'plan-pilot-id', name: 'pilot' });
    mocks.tenantCreate.mockResolvedValue({
      id: 'ten-courtesy',
      name: 'Cortesía C.A.',
      planId: 'plan-pilot-id',
      billingStatus: 'TRIALING',
      billingLimit: 3,
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Carla Cortesía',
        companyName: 'Cortesía C.A.',
        selectedPlanId: 'pilot',
        courtesyStarter: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { skipPaymentActivation: boolean };
    expect(body.skipPaymentActivation).toBe(true);
    expect(mocks.tenantCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          planId: 'plan-pilot-id',
          billingStatus: 'TRIALING',
          billingLimit: 3,
          allowOverage: false,
        }),
      }),
    );
  });

  it('does not re-grant courtesy TRIALING when existing membership already had a non-zero billingLimit', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-used', email: 'used@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-used', fullName: 'Pedro Usado' });
    mocks.membershipFindFirst.mockResolvedValue({
      tenantId: 'ten-used',
      tenant: { billingStatus: 'PAST_DUE', planId: 'plan-pilot-id', billingLimit: 3 },
    });
    mocks.planFindUnique.mockResolvedValue({ id: 'plan-pilot-id', name: 'pilot' });
    mocks.tenantUpdate.mockResolvedValue({
      id: 'ten-used',
      name: 'Usado C.A.',
      planId: 'plan-pilot-id',
      billingStatus: 'PAST_DUE',
      billingLimit: 3,
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Pedro Usado',
        companyName: 'Usado C.A.',
        selectedPlanId: 'pilot',
        courtesyStarter: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { skipPaymentActivation: boolean };
    expect(body.skipPaymentActivation).toBe(false);
    const updateArg = mocks.tenantUpdate.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(updateArg.data.billingStatus).toBeUndefined();
    expect(updateArg.data.billingLimit).toBeUndefined();
  });

  it('does not re-grant TRIALING for selectedPlanId=trial when existing membership already had a non-zero billingLimit', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    mocks.getAuthenticatedUser.mockResolvedValue({ id: 'usr-trial-used', email: 'trial-used@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValue(null);
    mocks.userProfileUpsert.mockResolvedValue({ id: 'usr-trial-used', fullName: 'Ana Trial' });
    mocks.membershipFindFirst.mockResolvedValue({
      tenantId: 'ten-trial-used',
      tenant: { billingStatus: 'PAST_DUE', planId: null, billingLimit: 3 },
    });
    mocks.planFindUnique.mockResolvedValue(null);
    mocks.tenantUpdate.mockResolvedValue({
      id: 'ten-trial-used',
      name: 'Trial Usado C.A.',
      planId: null,
      billingStatus: 'PAST_DUE',
      billingLimit: 3,
      isOnboarded: true,
    });

    const req = new Request('http://localhost/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ana Trial',
        companyName: 'Trial Usado C.A.',
        selectedPlanId: 'trial',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { skipPaymentActivation: boolean };
    expect(body.skipPaymentActivation).toBe(false);
    const updateArg = mocks.tenantUpdate.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(updateArg.data.billingStatus).toBeUndefined();
    expect(updateArg.data.billingLimit).toBeUndefined();
  });
});
