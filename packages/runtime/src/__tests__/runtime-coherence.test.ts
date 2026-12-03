import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BatchPipelineResult, InvoiceItemInput, PipelinePorts, PipelineRunOptions } from '@tariffos/agent';
import type { ClassificationLinePayload } from '@tariffos/shared-types';

const mocks = vi.hoisted(() => ({
  systemSettingFindUnique: vi.fn<() => Promise<unknown>>(),
  systemSettingUpsert: vi.fn<() => Promise<unknown>>(),
  systemSettingDeleteMany: vi.fn<() => Promise<unknown>>(),
  membershipFindFirst: vi.fn<() => Promise<unknown>>(),
  platformAdminFindUnique: vi.fn<() => Promise<unknown>>(),
  userProfileFindUnique: vi.fn<() => Promise<unknown>>(),
  provisionInternalAdminWorkspace: vi.fn<() => Promise<{ tenantId: string }>>(),
  checkBillingLimit: vi.fn<() => Promise<unknown>>(),
  recordUsageDelta: vi.fn<() => Promise<void>>(),
  decisionArtifactCount: vi.fn<() => Promise<number>>(),
  decisionArtifactCreate: vi.fn<() => Promise<{ id: string }>>(),
  countryFindUnique: vi.fn<() => Promise<unknown>>(),
  classifyInvoiceBatch: vi.fn<
    (items: InvoiceItemInput[], ports: PipelinePorts, options: PipelineRunOptions) => Promise<BatchPipelineResult>
  >(),
}));

vi.mock('@tariffos/database', () => ({
  prisma: {
    systemSetting: {
      findUnique: mocks.systemSettingFindUnique,
      upsert: mocks.systemSettingUpsert,
      deleteMany: mocks.systemSettingDeleteMany,
    },
    membership: {
      findFirst: mocks.membershipFindFirst,
    },
    platformAdmin: {
      findUnique: mocks.platformAdminFindUnique,
    },
    userProfile: {
      findUnique: mocks.userProfileFindUnique,
    },
  },
  db: {
    forTenant: () => ({
      decisionArtifact: {
        count: mocks.decisionArtifactCount,
        create: mocks.decisionArtifactCreate,
      },
    }),
    forSystem: () => ({
      country: {
        findUnique: mocks.countryFindUnique,
      },
    }),
  },
  billingService: {
    checkBillingLimit: mocks.checkBillingLimit,
    recordUsageDelta: mocks.recordUsageDelta,
  },
  provisionInternalAdminWorkspace: mocks.provisionInternalAdminWorkspace,
}));

import {
  getActiveLlmRuntimeConfig,
  invalidateLlmRuntimeConfigCache,
  readSystemLlmRuntimeOverride,
  resetLlmRuntimeConfig,
  resolveTenantMembershipForUser,
  runAuthorizedClassificationBatch,
  saveLlmRuntimeConfig,
} from '../index.js';

function makeLine(lineId: string): ClassificationLinePayload {
  return {
    lineId,
    product: `Producto ${lineId}`,
    hsCode: '8504.40.90.00',
    officialDescription: 'Convertidores estáticos',
    originCountry: 'CN',
    confidenceLevel: 'Alto',
    confidencePct: 91,
    confidenceReason: 'Match oficial',
    rgiSteps: [],
    alternatives: [],
    rejected: [],
    flags: [],
    unresolved: [],
    duties: {
      cif: 500,
      adValoremRate: 14,
      arancelAmount: 70,
      ivaRate: 16,
      ivaAmount: 91.2,
      unit: 'u',
    },
    tierUsed: 'tier2_rgi',
    verifiedAgainstDb: true,
    modelUsed: 'google/gemini-2.5-flash',
  };
}

describe('@tariffos/runtime coherence', () => {
  const envBackup = { ...process.env };

  afterEach(() => {
    vi.clearAllMocks();
    invalidateLlmRuntimeConfigCache();
    process.env = { ...envBackup };
  });

  it('invalidates the shared LLM cache for both getActiveLlmRuntimeConfig and readSystemLlmRuntimeOverride', async () => {
    process.env.DATABASE_URL = 'postgres://test';
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'g-key';
    process.env.OPENROUTER_API_KEY = 'or-key';

    let storedJson: string | null = JSON.stringify({
      provider: 'google',
      model: 'gemini-2.5-flash',
      deepModel: 'gemini-2.5-pro',
    });
    mocks.systemSettingFindUnique.mockImplementation(async () =>
      storedJson ? { value: storedJson, updatedAt: new Date('2026-12-02T12:00:00Z') } : null,
    );
    mocks.systemSettingUpsert.mockImplementation(async () => ({
      updatedAt: new Date('2026-12-02T12:05:00Z'),
    }));
    mocks.systemSettingDeleteMany.mockImplementation(async () => ({ count: 1 }));

    const initialOverride = await readSystemLlmRuntimeOverride();
    expect(initialOverride).toEqual({
      provider: 'google',
      model: 'gemini-2.5-flash',
      baseUrl: null,
    });

    storedJson = JSON.stringify({
      provider: 'openrouter',
      model: 'nvidia/nemotron-3.5-super-vl',
      deepModel: 'nvidia/nemotron-3.5-super-vl',
    });

    await saveLlmRuntimeConfig({
      provider: 'openrouter',
      model: 'nvidia/nemotron-3.5-super-vl',
      deepModel: 'nvidia/nemotron-3.5-super-vl',
    });

    const [updatedOverride, active] = await Promise.all([
      readSystemLlmRuntimeOverride(),
      getActiveLlmRuntimeConfig(),
    ]);
    expect(updatedOverride).toEqual({
      provider: 'openrouter',
      model: 'nvidia/nemotron-3.5-super-vl',
      baseUrl: null,
    });
    expect(active.provider).toBe('openrouter');

    storedJson = null;
    await resetLlmRuntimeConfig();
    expect(await readSystemLlmRuntimeOverride()).toBeNull();
  });

  it('auto-provisions internal workspace for super_admin in resolveTenantMembershipForUser', async () => {
    mocks.membershipFindFirst.mockResolvedValueOnce(null);
    mocks.platformAdminFindUnique.mockResolvedValueOnce({ role: 'super_admin', isActive: true });
    mocks.provisionInternalAdminWorkspace.mockResolvedValueOnce({ tenantId: 'ten-internal-sa' });

    const resolved = await resolveTenantMembershipForUser({
      userId: 'user-sa-1',
      email: 'admin@haforis.com',
    });

    expect(resolved).toEqual({
      tenantId: 'ten-internal-sa',
      role: 'OWNER',
      isSuperAdmin: true,
    });
    expect(mocks.provisionInternalAdminWorkspace).toHaveBeenCalledTimes(1);
  });

  it('enforces batch quota and attaches DecisionArtifact auditMeta to every classified line', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'g-key';

    mocks.systemSettingFindUnique.mockResolvedValueOnce(null);
    mocks.membershipFindFirst.mockResolvedValueOnce({ email: 'user@agencia.ve' });
    mocks.platformAdminFindUnique.mockResolvedValueOnce(null);
    mocks.userProfileFindUnique.mockResolvedValueOnce({ role: 'user' });
    mocks.checkBillingLimit.mockResolvedValueOnce({ allowed: true });
    mocks.classifyInvoiceBatch.mockResolvedValueOnce({
      lines: [makeLine('l1'), makeLine('l2')],
      stats: {
        totalLines: 2,
        uniqueItems: 2,
        blockedByPreGate: 0,
        tier0Hits: 0,
        tier1Hits: 0,
        tier2Hits: 2,
        webGroundingUsed: 0,
      },
    });
    mocks.decisionArtifactCount.mockResolvedValue(0);
    mocks.countryFindUnique.mockResolvedValue({ datasetVersion: 've-2026.01' });
    mocks.decisionArtifactCreate
      .mockResolvedValueOnce({ id: 'art-l1' })
      .mockResolvedValueOnce({ id: 'art-l2' });

    const out = await runAuthorizedClassificationBatch(
      {
        tenantId: 'ten-ve',
        userId: 'user-1',
        countryCode: 'VE',
        isBatch: true,
        items: [
          { lineId: 'l1', description: 'Inversor solar', originCountry: 'CN', cifValue: 500 },
          { lineId: 'l2', description: 'Batería litio', originCountry: 'CN', cifValue: 500 },
        ],
      },
      { classifyBatch: mocks.classifyInvoiceBatch },
    );

    expect(mocks.checkBillingLimit).toHaveBeenCalledWith('ten-ve', {
      requestedCount: 2,
      isBatch: true,
    });
    expect(mocks.decisionArtifactCreate).toHaveBeenCalledTimes(2);
    expect(mocks.recordUsageDelta).toHaveBeenCalledTimes(2);
    expect(out.lines[0]?.auditMeta).toMatchObject({ artifactId: 'art-l1', datasetVersion: 've-2026.01' });
    expect(out.lines[1]?.auditMeta).toMatchObject({ artifactId: 'art-l2', datasetVersion: 've-2026.01' });
  });
});
