import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  resolveCloudTenantContext: vi.fn(),
  findUnique: vi.fn(),
  upsert: vi.fn(),
  tenantFindUnique: vi.fn(),
  tenantUpdateMany: vi.fn(),
  uploadBrokerSignature: vi.fn(),
  downloadBrokerSignatureAsDataUrl: vi.fn(),
}));

vi.mock('@/lib/agent/cloud-session', () => ({
  resolveCloudTenantContext: mocks.resolveCloudTenantContext,
}));

vi.mock('@/lib/workspace/signature-storage', () => ({
  uploadBrokerSignature: mocks.uploadBrokerSignature,
  downloadBrokerSignatureAsDataUrl: mocks.downloadBrokerSignatureAsDataUrl,
}));

vi.mock('@tariffos/database', () => {
  const mockPrisma = {
    userProfile: {
      findUnique: mocks.findUnique,
      upsert: mocks.upsert,
    },
    tenant: {
      findUnique: mocks.tenantFindUnique,
      updateMany: mocks.tenantUpdateMany,
    },
  };
  return {
    prisma: mockPrisma,
    db: {
      forTenant: () => mockPrisma,
      forSystem: () => mockPrisma,
    },
  };
});

import { GET, PUT } from './route';

describe('/api/workspace/profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveCloudTenantContext.mockResolvedValue({
      ok: true,
      context: { userId: 'u-1', userEmail: 'erika@tariffos.ve', tenantId: 't-1', role: 'OWNER' },
    });
    mocks.tenantFindUnique.mockResolvedValue({ approvalWorkflowMode: 'always_review' });
    mocks.tenantUpdateMany.mockResolvedValue({ count: 1 });
  });

  it('loads UserProfile with stored broker signature data URL and uploads new signature on PUT', async () => {
    const now = new Date('2026-11-26T10:00:00Z');
    const sigUrl = 'data:image/png;base64,ZmFrZS1zaWc=';
    mocks.findUnique.mockResolvedValue({
      fullName: 'Erika Peña',
      companyName: 'Aduanas Venezuela',
      brokerLicense: 'SENIAT-881',
      approvalWorkflowMode: 'agent_decides',
      autoOpenCanvas: false,
      defaultIncoterm: 'CIF',
      preferredCurrency: 'USD',
      detailLevel: 'exhaustive',
      role: 'Agente Titular',
      signatureStorageKey: 'u-1/signature.png',
      updatedAt: now,
    });
    mocks.downloadBrokerSignatureAsDataUrl.mockResolvedValueOnce(sigUrl);
    mocks.uploadBrokerSignature.mockResolvedValueOnce('u-1/signature.png');

    const getRes = await GET();
    expect(getRes.status).toBe(200);
    const json = (await getRes.json()) as {
      profile: {
        fullName: string;
        detailLevel: string;
        approvalWorkflowMode: string;
        autoOpenCanvas: boolean;
        brokerSignatureDataUrl?: string;
      };
    };
    expect(json.profile.fullName).toBe('Erika Peña');
    expect(json.profile.detailLevel).toBe('exhaustive');
    expect(json.profile.approvalWorkflowMode).toBe('always_review');
    expect(json.profile.autoOpenCanvas).toBe(false);
    expect(json.profile.brokerSignatureDataUrl).toBe(sigUrl);
    expect(mocks.downloadBrokerSignatureAsDataUrl).toHaveBeenCalledWith('u-1/signature.png');

    const putRes = await PUT(
      new Request('http://localhost/api/workspace/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json.profile),
      }),
    );
    expect(putRes.status).toBe(200);
    expect(mocks.uploadBrokerSignature).toHaveBeenCalledWith('u-1', sigUrl);
    expect(mocks.tenantUpdateMany).toHaveBeenCalledWith({
      where: { id: 't-1' },
      data: { approvalWorkflowMode: 'always_review' },
    });
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          position: 'Agente Titular',
          autoOpenCanvas: false,
          signatureStorageKey: 'u-1/signature.png',
        }),
        create: expect.objectContaining({
          id: 'u-1',
          position: 'Agente Titular',
          autoOpenCanvas: false,
          signatureStorageKey: 'u-1/signature.png',
        }),
      }),
    );
    const firstUpsert = mocks.upsert.mock.calls[0]?.[0] as {
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    };
    expect('role' in firstUpsert.update).toBe(false);
    expect('role' in firstUpsert.create).toBe(false);
  });

  it('preserves profiles.role super_admin on GET and falls back to default job title when position is null', async () => {
    mocks.findUnique.mockResolvedValueOnce({
      fullName: 'Erick',
      companyName: 'TariffOS',
      brokerLicense: null,
      approvalWorkflowMode: 'agent_decides',
      defaultIncoterm: 'FOB',
      preferredCurrency: 'USD',
      detailLevel: 'standard',
      position: null,
      role: 'super_admin',
      signatureStorageKey: null,
      updatedAt: new Date('2026-11-27T10:00:00Z'),
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { profile: { role: string } };
    expect(json.profile.role).toBe('Agente de Aduanas');
  });

  it('preserves existing signatureStorageKey when brokerSignatureDataUrl is omitted and clears it when empty string', async () => {
    const baseProfile = {
      fullName: 'Erika Peña',
      email: 'erika@tariffos.ve',
      role: 'Agente Titular',
      companyName: 'Aduanas Venezuela',
      brokerLicense: 'SENIAT-881',
      themePreference: 'light',
      defaultJurisdictionId: 've-seniat',
      defaultIncoterm: 'FOB',
      preferredCurrency: 'USD',
      detailLevel: 'standard',
      approvalWorkflowMode: 'agent_decides',
      autoOpenCanvas: true,
      updatedAt: '2026-11-27T10:00:00Z',
    };

    const keepRes = await PUT(
      new Request('http://localhost/api/workspace/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(baseProfile),
      }),
    );
    expect(keepRes.status).toBe(200);
    expect(mocks.uploadBrokerSignature).not.toHaveBeenCalled();
    const keepCall = mocks.upsert.mock.calls[0]?.[0] as { update: Record<string, unknown> };
    expect('signatureStorageKey' in keepCall.update).toBe(false);

    const clearRes = await PUT(
      new Request('http://localhost/api/workspace/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...baseProfile, brokerSignatureDataUrl: '' }),
      }),
    );
    expect(clearRes.status).toBe(200);
    expect(mocks.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ signatureStorageKey: null }),
      }),
    );
  });

  it('allows REVIEWER (Capacitado Aduanero) to update approvalWorkflowMode while restricting ANALYST to personal fields', async () => {
    const payload = {
      fullName: 'Lucía Valdivia',
      email: 'lucia@tariffos.ve',
      role: 'Capacitado Aduanero',
      companyName: 'Aduanas Venezuela',
      brokerLicense: 'REV-12',
      themePreference: 'light',
      defaultJurisdictionId: 've-seniat',
      defaultIncoterm: 'FOB',
      preferredCurrency: 'USD',
      detailLevel: 'standard',
      approvalWorkflowMode: 'direct_seal',
      autoOpenCanvas: true,
      updatedAt: '2026-11-28T10:00:00Z',
    };

    vi.clearAllMocks();
    mocks.resolveCloudTenantContext.mockResolvedValueOnce({
      ok: true,
      context: { userId: 'u-2', userEmail: 'lucia@tariffos.ve', tenantId: 't-1', role: 'REVIEWER' },
    });
    const reviewerRes = await PUT(
      new Request('http://localhost/api/workspace/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    );
    expect(reviewerRes.status).toBe(200);
    expect(mocks.tenantUpdateMany).toHaveBeenCalledWith({
      where: { id: 't-1' },
      data: { approvalWorkflowMode: 'direct_seal' },
    });
    const reviewerCall = mocks.upsert.mock.calls[0]?.[0] as {
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    };
    expect(reviewerCall.update.approvalWorkflowMode).toBe('direct_seal');
    expect(reviewerCall.create.approvalWorkflowMode).toBe('direct_seal');

    vi.clearAllMocks();
    mocks.resolveCloudTenantContext.mockResolvedValueOnce({
      ok: true,
      context: { userId: 'u-3', userEmail: 'ana@tariffos.ve', tenantId: 't-1', role: 'ANALYST' },
    });
    const analystRes = await PUT(
      new Request('http://localhost/api/workspace/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, autoOpenCanvas: false }),
      }),
    );
    expect(analystRes.status).toBe(200);
    expect(mocks.tenantUpdateMany).not.toHaveBeenCalled();
    const analystCall = mocks.upsert.mock.calls[0]?.[0] as {
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    };
    expect(analystCall.update.fullName).toBe('Lucía Valdivia');
    expect(analystCall.update.autoOpenCanvas).toBe(false);
    expect('approvalWorkflowMode' in analystCall.update).toBe(false);
    expect(analystCall.create.approvalWorkflowMode).toBe('agent_decides');
  });

  it('persists and returns themePreference, defaultJurisdictionId, predictiveSearchEnabled, and webEnrichmentEnabled', async () => {
    mocks.findUnique.mockResolvedValueOnce({
      fullName: 'Erika Peña',
      companyName: 'Aduanas Venezuela',
      brokerLicense: 'SENIAT-881',
      themePreference: 'system',
      defaultJurisdictionId: 'co-dian',
      approvalWorkflowMode: 'agent_decides',
      autoOpenCanvas: true,
      predictiveSearchEnabled: false,
      webEnrichmentEnabled: false,
      defaultIncoterm: 'CIF',
      preferredCurrency: 'EUR',
      detailLevel: 'exhaustive',
      role: 'user',
      position: 'Agente de Aduanas',
      signatureStorageKey: null,
      updatedAt: new Date('2026-12-05T00:00:00Z'),
    });

    const getRes = await GET();
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      profile: {
        themePreference: string;
        defaultJurisdictionId: string;
        predictiveSearchEnabled?: boolean;
        webEnrichmentEnabled?: boolean;
      };
    };
    expect(getJson.profile.themePreference).toBe('system');
    expect(getJson.profile.defaultJurisdictionId).toBe('co-dian');
    expect(getJson.profile.predictiveSearchEnabled).toBe(false);
    expect(getJson.profile.webEnrichmentEnabled).toBe(false);

    const putRes = await PUT(
      new Request('http://localhost/api/workspace/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Erika Peña',
          email: 'erika@tariffos.ve',
          role: 'Agente de Aduanas',
          companyName: 'Aduanas Venezuela',
          brokerLicense: 'SENIAT-881',
          themePreference: 'dark',
          defaultJurisdictionId: 'pa-ana',
          defaultIncoterm: 'CIF',
          preferredCurrency: 'EUR',
          detailLevel: 'exhaustive',
          approvalWorkflowMode: 'agent_decides',
          autoOpenCanvas: true,
          predictiveSearchEnabled: false,
          webEnrichmentEnabled: false,
          updatedAt: '2026-12-05T00:00:00Z',
        }),
      }),
    );
    expect(putRes.status).toBe(200);
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          themePreference: 'dark',
          defaultJurisdictionId: 'pa-ana',
          predictiveSearchEnabled: false,
          webEnrichmentEnabled: false,
        }),
        create: expect.objectContaining({
          themePreference: 'dark',
          defaultJurisdictionId: 'pa-ana',
          predictiveSearchEnabled: false,
          webEnrichmentEnabled: false,
        }),
      }),
    );
  });
});
