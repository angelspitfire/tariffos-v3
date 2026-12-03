import type { ClassificationLinePayload } from '@tariffos/shared-types';
import { createTenantClientWithBase } from '@tariffos/database';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transactionCalls: [] as Array<unknown>,
  filingLineUpsert: vi.fn(),
  filingLineDeleteMany: vi.fn(),
  filingLineCreateMany: vi.fn(),
  filingUpdateMany: vi.fn(),
  recordUsageDelta: vi.fn(),
  executeRaw: vi.fn().mockResolvedValue(0),
}));

vi.mock('@tariffos/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tariffos/database')>();
  const fakeTx = {
    $executeRaw: mocks.executeRaw,
    filingLine: {
      upsert: mocks.filingLineUpsert,
      deleteMany: mocks.filingLineDeleteMany,
      createMany: mocks.filingLineCreateMany,
    },
    filing: {
      updateMany: mocks.filingUpdateMany,
    },
  };
  const fakeBase = {
    $transaction: vi.fn(async (fn: (tx: typeof fakeTx) => Promise<unknown>, opts?: unknown) => {
      mocks.transactionCalls.push(opts);
      return fn(fakeTx);
    }),
    $extends: vi.fn((ext: {
      client: Record<string, (...args: unknown[]) => unknown>;
    }) => ({
      ...ext.client,
    })),
  };
  return {
    ...actual,
    billingService: {
      recordUsageDelta: mocks.recordUsageDelta,
    },
    db: {
      forTenant: (tenantId: string) =>
        actual.createTenantClientWithBase(fakeBase as never, tenantId),
    },
  };
});

import { mapLineStatus, persistFilingLinesAndUsage } from '../batch/persist-filing.js';

function makeLine(index: number): ClassificationLinePayload {
  return {
    lineId: `line-${index + 1}`,
    product: `Mercancía industrial #${index + 1}`,
    hsCode: '8504.40.90.00',
    officialDescription: 'Convertidores estáticos',
    originCountry: 'CN',
    confidenceLevel: 'Alto',
    confidencePct: 95,
    confidenceReason: 'Match oficial',
    rgiSteps: [],
    alternatives: [],
    rejected: [],
    flags: [],
    unresolved: [],
    duties: {
      cif: 100 + index,
      adValoremRate: 14,
      arancelAmount: 14,
      ivaRate: 16,
      ivaAmount: 18,
      unit: 'u',
      calculationSnapshot: { engineVersion: '2.0', tariffCode: '8504.40.90.00' },
    },
    tierUsed: 'tier2_rgi',
    verifiedAgainstDb: true,
    modelUsed: 'google/gemini-2.5-flash',
    tokenUsage: { inputTokens: 10, outputTokens: 5 },
  };
}

describe('persistFilingLinesAndUsage (bulk single $tenantTransaction)', () => {
  afterEach(() => {
    mocks.transactionCalls.length = 0;
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('persists 200 lines in 1 $tenantTransaction with timeout 15_000 and chunked createMany (0 per-row upserts)', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    expect(typeof createTenantClientWithBase).toBe('function');

    mocks.filingLineDeleteMany.mockResolvedValue({ count: 0 });
    mocks.filingLineCreateMany.mockResolvedValue({ count: 100 });
    mocks.filingUpdateMany.mockResolvedValue({ count: 1 });
    mocks.recordUsageDelta.mockResolvedValue(undefined);

    const lines = Array.from({ length: 200 }, (_, idx) => makeLine(idx));
    const result = await persistFilingLinesAndUsage({
      filingId: 'fil-200',
      tenantId: 'tenant-ve',
      lines,
    });

    expect(result).toEqual({ persisted: 200 });
    expect(mocks.transactionCalls).toHaveLength(1);
    expect(mocks.transactionCalls[0]).toEqual({ timeout: 15_000 });
    expect(mocks.filingLineUpsert).not.toHaveBeenCalled();
    expect(mocks.filingLineDeleteMany).toHaveBeenCalledWith({
      where: { filingId: 'fil-200', tenantId: 'tenant-ve' },
    });
    expect(mocks.filingLineCreateMany).toHaveBeenCalledTimes(2);
    expect(mocks.filingLineCreateMany.mock.calls[0]?.[0]?.data).toHaveLength(100);
    expect(mocks.filingLineCreateMany.mock.calls[0]?.[0]?.data[0]).toMatchObject({
      tenantId: 'tenant-ve',
      filingId: 'fil-200',
      lineNumber: 1,
      status: 'AUTO',
      taxBreakdown: expect.objectContaining({
        calculationSnapshot: { engineVersion: '2.0', tariffCode: '8504.40.90.00' },
      }),
    });
    expect(mocks.filingLineCreateMany.mock.calls[1]?.[0]?.data).toHaveLength(100);
    expect(mocks.filingLineCreateMany.mock.calls[1]?.[0]?.data[99]).toMatchObject({
      lineNumber: 200,
    });
    expect(mocks.filingUpdateMany).toHaveBeenCalledWith({
      where: { id: 'fil-200', tenantId: 'tenant-ve' },
      data: { status: 'Completed' },
    });
    expect(mocks.recordUsageDelta).toHaveBeenCalledWith('tenant-ve', {
      count: 200,
      inputTokens: 2000,
      outputTokens: 1000,
    });
  });

  it('maps pending_merceology lines to NEEDS_INFO instead of BLOCKED', () => {
    const pending = makeLine(0);
    pending.tierUsed = 'pending_merceology' as never;
    expect(mapLineStatus(pending)).toBe('NEEDS_INFO');
  });
});
