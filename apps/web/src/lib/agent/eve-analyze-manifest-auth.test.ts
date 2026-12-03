// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { A2UIEnvelopeSchema } from '@tariffos/shared-types';

const mocks = vi.hoisted(() => ({
  membershipFindFirst: vi.fn(),
  checkBillingLimit: vi.fn(),
  recordUsageDelta: vi.fn(),
  decisionArtifactCount: vi.fn(),
  decisionArtifactCreate: vi.fn(),
  countryFindUnique: vi.fn(),
  customRuleFindMany: vi.fn(),
  productMasterFindFirst: vi.fn(),
  nationalTariffFindFirst: vi.fn(),
  hsPermitFindMany: vi.fn(),
  systemSettingFindUnique: vi.fn(),
}));

vi.mock('@tariffos/database', () => {
  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    $tenantQueryRaw: vi.fn().mockResolvedValue([]),
    membership: { findFirst: mocks.membershipFindFirst },
    platformAdmin: { findUnique: vi.fn().mockResolvedValue(null) },
    userProfile: { findUnique: vi.fn().mockResolvedValue(null) },
    systemSetting: { findUnique: mocks.systemSettingFindUnique },
    customClassificationRule: { findMany: mocks.customRuleFindMany },
    productMaster: { findFirst: mocks.productMasterFindFirst },
    nationalTariff: {
      findFirst: mocks.nationalTariffFindFirst,
      findMany: vi.fn().mockResolvedValue([]),
    },
    hsPermitRequirement: { findMany: mocks.hsPermitFindMany },
    legalKnowledgeChunk: { findMany: vi.fn().mockResolvedValue([]) },
    country: { findUnique: mocks.countryFindUnique },
    decisionArtifact: {
      count: mocks.decisionArtifactCount,
      create: mocks.decisionArtifactCreate,
    },
  };
  return {
    Prisma: { empty: {}, sql: vi.fn(() => ({})) },
    billingService: {
      checkBillingLimit: mocks.checkBillingLimit,
      recordUsageDelta: mocks.recordUsageDelta,
    },
    prisma: mockPrisma,
    db: {
      forTenant: () => mockPrisma,
      forSystem: () => mockPrisma,
    },
  };
});

import { executeAnalyzeInvoiceManifest } from '../../../../../agent/tools/analyze_invoice_manifest';

const SAMPLE_ITEMS = [
  {
    sku: 'INV-5KW-01',
    description: 'Inversor solar híbrido 5kW 48V MPPT',
    originCountry: 'CN',
    cifValue: 1200,
  },
  {
    sku: 'INV-5KW-01',
    description: 'Inversor solar híbrido 5kW 48V MPPT',
    originCountry: 'CN',
    cifValue: 800,
  },
];

describe('Eve analyze_invoice_manifest cloud authorization & audit persistence', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('blocks manifest classification in cloud mode when plan/quota rejects batch without invoking pipeline', async () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUD_MODE', 'true');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');

    mocks.membershipFindFirst.mockResolvedValue({ tenantId: 'tenant-ve', role: 'OWNER', email: 'op@ve.com' });
    mocks.checkBillingLimit.mockResolvedValue({ allowed: false, reason: 'BATCH_NOT_IN_PLAN' });

    const snapshots = [];
    for await (const snap of executeAnalyzeInvoiceManifest(
      {
        documentReference: 'FAC-2026-01',
        countryCode: 'VE',
        deepMode: false,
        items: SAMPLE_ITEMS,
      },
      { auth: { current: { principalId: 'user-1', authenticator: 'supabase' } } },
    )) {
      snapshots.push(snap);
    }

    const last = snapshots.at(-1);
    expect(last?.envelope).toBeNull();
    expect(last?.error).toMatch(/lotes/i);
    expect(mocks.checkBillingLimit).toHaveBeenCalledWith('tenant-ve', {
      requestedCount: 2,
      isBatch: true,
    });
    expect(mocks.customRuleFindMany).not.toHaveBeenCalled();
    expect(mocks.decisionArtifactCreate).not.toHaveBeenCalled();
  });

  it('enforces quota, persists DecisionArtifact + usage per line, and yields batch_manifest in cloud mode', async () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUD_MODE', 'true');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');

    mocks.membershipFindFirst.mockResolvedValue({ tenantId: 'tenant-ve', role: 'OWNER', email: 'op@ve.com' });
    mocks.checkBillingLimit.mockResolvedValue({ allowed: true });
    mocks.systemSettingFindUnique.mockResolvedValue(null);
    mocks.customRuleFindMany.mockResolvedValue([
      {
        tenantId: 'tenant-ve',
        inputDescription: 'INV-5KW-01',
        targetHsCode: '8504.40.90.00',
        confidence: 0.99,
      },
    ]);
    mocks.productMasterFindFirst.mockResolvedValue(null);
    mocks.nationalTariffFindFirst.mockResolvedValue({
      hsCode: '8504.40.90.00',
      description: 'Los demás convertidores estáticos',
      adValorem: 14,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    });
    mocks.hsPermitFindMany.mockResolvedValue([]);
    mocks.decisionArtifactCount.mockResolvedValue(0);
    mocks.decisionArtifactCreate
      .mockResolvedValueOnce({ id: 'art-line-1' })
      .mockResolvedValueOnce({ id: 'art-line-2' });
    mocks.countryFindUnique.mockResolvedValue({ datasetVersion: '2026.01' });
    mocks.recordUsageDelta.mockResolvedValue(undefined);

    const snapshots = [];
    for await (const snap of executeAnalyzeInvoiceManifest(
      {
        documentReference: 'FAC-2026-02',
        countryCode: 'VE',
        deepMode: false,
        items: SAMPLE_ITEMS,
      },
      { auth: { current: { principalId: 'user-1', authenticator: 'supabase' } } },
    )) {
      snapshots.push(snap);
    }

    const last = snapshots.at(-1);
    expect(last?.kind).toBe('envelope');
    expect(last?.error).toBeUndefined();
    const envelope = A2UIEnvelopeSchema.parse(last?.envelope);
    expect(envelope.canvasComponents[0]?.type).toBe('batch_manifest');

    expect(mocks.decisionArtifactCreate).toHaveBeenCalledTimes(2);
    expect(mocks.decisionArtifactCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: 'tenant-ve',
        userId: 'user-1',
        datasetVersion: '2026.01',
      }),
    });
    expect(mocks.recordUsageDelta).toHaveBeenCalledTimes(2);
  });
});
