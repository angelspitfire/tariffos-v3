import { describe, expect, it, vi } from 'vitest';
import type {
  AuditArtifactMeta,
  ClassificationLinePayload,
  StreamProgressEvent,
} from '@tariffos/shared-types';
import {
  AuthorizedClassificationError,
  executeAuthorizedClassification,
  type AuthorizedClassificationDeps,
} from './authorized-classification.js';

function makeSampleLine(lineId: string, hsCode = '8504.40.90.00'): ClassificationLinePayload {
  return {
    lineId,
    product: `Producto ${lineId}`,
    hsCode,
    officialDescription: 'Convertidores estáticos',
    originCountry: 'CN',
    confidenceLevel: 'Alto',
    confidencePct: 92,
    confidenceReason: 'Match oficial',
    rgiSteps: [],
    alternatives: [],
    rejected: [],
    flags: [],
    unresolved: [],
    duties: {
      cif: 1000,
      adValoremRate: 14,
      arancelAmount: 140,
      ivaRate: 16,
      ivaAmount: 182.4,
      unit: 'u',
    },
    tierUsed: 'tier2_rgi',
    verifiedAgainstDb: true,
    modelUsed: 'google/gemini-2.5-flash',
  };
}

function createDeps(overrides?: Partial<AuthorizedClassificationDeps>): AuthorizedClassificationDeps {
  return {
    quota: {
      isSuperAdmin: vi.fn(async () => false),
      checkQuota: vi.fn(async () => ({ allowed: true })),
    },
    llmConfig: {
      getActiveConfig: vi.fn(async () => ({
        provider: 'google',
        model: 'gemini-2.5-flash',
        deepModel: 'gemini-2.5-pro',
        baseUrl: null,
      })),
    },
    flags: {
      resolveFlags: vi.fn(async () => ({
        rgiDeepModeEnabled: true,
      })),
    },
    createPipelinePorts: vi.fn(() => ({
      findSkuPrecedent: vi.fn(async () => null),
      searchTariffCandidates: vi.fn(async () => []),
      getLegalNotes: vi.fn(async () => []),
      verifyHsCode: vi.fn(async () => null),
      runRgiReasoning: vi.fn(async () => ({
        hsCode: '8504.40.90.00',
        officialDescription: 'Convertidores estáticos',
        confidenceLevel: 'Alto' as const,
        confidencePct: 90,
        confidenceReason: 'Test',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        unresolved: [],
        flags: [],
        modelUsed: 'google/gemini-2.5-flash',
      })),
    })),
    audit: {
      persistLineOutcome: vi.fn(async (_params) => ({
        artifactId: 'art-1',
        version: 1,
        sourceSha256: 'sha-1',
      })),
    },
    classifyBatch: vi.fn<NonNullable<AuthorizedClassificationDeps['classifyBatch']>>(async (items) => ({
      lines: items.map((item) => makeSampleLine(item.lineId)),
      stats: {
        totalLines: items.length,
        uniqueItems: items.length,
        blockedByPreGate: 0,
        tier0Hits: 0,
        tier1Hits: 0,
        tier2Hits: items.length,
        webGroundingUsed: 0,
      },
    })),
    ...overrides,
  };
}

describe('executeAuthorizedClassification (pure application use-case)', () => {
  it('rejects unsupported live countries before touching quota or pipeline', async () => {
    const deps = createDeps();

    await expect(
      executeAuthorizedClassification(
        {
          tenantId: 'ten-1',
          countryCode: 'XX',
          items: [{ lineId: 'l1', description: 'Motor eléctrico 5HP', originCountry: 'CN', cifValue: 500 }],
        },
        deps,
      ),
    ).rejects.toMatchObject({
      status: 422,
      code: 'UNSUPPORTED_COUNTRY',
    });

    expect(deps.quota.checkQuota).not.toHaveBeenCalled();
    expect(deps.classifyBatch).not.toHaveBeenCalled();
  });

  it('rejects exhausted quota (402) and BATCH_NOT_IN_PLAN (403) across single and multi-item calls', async () => {
    const singleDeps = createDeps({
      quota: {
        isSuperAdmin: vi.fn(async () => false),
        checkQuota: vi.fn(async () => ({
          allowed: false,
          status: 402,
          code: 'LIMIT_REACHED',
          error: 'Classification quota reached',
        })),
      },
    });

    await expect(
      executeAuthorizedClassification(
        {
          tenantId: 'ten-1',
          countryCode: 'VE',
          items: [{ lineId: 'l1', description: 'Inversor solar 5kW', originCountry: 'CN', cifValue: 1000 }],
        },
        singleDeps,
      ),
    ).rejects.toMatchObject({ status: 402, code: 'LIMIT_REACHED' });
    expect(singleDeps.quota.checkQuota).toHaveBeenCalledWith('ten-1', {
      requestedCount: 1,
      isBatch: false,
    });
    expect(singleDeps.classifyBatch).not.toHaveBeenCalled();
    expect(singleDeps.audit.persistLineOutcome).not.toHaveBeenCalled();

    const batchDeps = createDeps({
      quota: {
        isSuperAdmin: vi.fn(async () => false),
        checkQuota: vi.fn(async () => ({
          allowed: false,
          status: 403,
          code: 'BATCH_NOT_IN_PLAN',
          error: 'Tu plan actual no incluye procesamiento masivo por lotes.',
        })),
      },
    });

    await expect(
      executeAuthorizedClassification(
        {
          tenantId: 'ten-1',
          countryCode: 'VE',
          isBatch: true,
          items: [
            { lineId: 'l1', description: 'Ítem 1', originCountry: 'CN', cifValue: 100 },
            { lineId: 'l2', description: 'Ítem 2', originCountry: 'CN', cifValue: 200 },
            { lineId: 'l3', description: 'Ítem 3', originCountry: 'CN', cifValue: 300 },
          ],
        },
        batchDeps,
      ),
    ).rejects.toMatchObject({ status: 403, code: 'BATCH_NOT_IN_PLAN' });
    expect(batchDeps.quota.checkQuota).toHaveBeenCalledWith('ten-1', {
      requestedCount: 3,
      isBatch: true,
    });
    expect(batchDeps.classifyBatch).not.toHaveBeenCalled();
    expect(batchDeps.audit.persistLineOutcome).not.toHaveBeenCalled();
  });

  it('bypasses quota for super_admin, clamps deepMode via flags, and attaches auditMeta to every line', async () => {
    const progressEvents: StreamProgressEvent[] = [];
    const persistSpy = vi.fn(async ({ line }: { line: ClassificationLinePayload }): Promise<AuditArtifactMeta> => ({
      artifactId: `art-${line.lineId}`,
      version: 1,
      datasetVersion: '2026.01',
      sourceSha256: `sha-${line.lineId}`,
    }));
    const deps = createDeps({
      quota: {
        isSuperAdmin: vi.fn(async () => true),
        checkQuota: vi.fn(async () => ({ allowed: false, status: 402, code: 'LIMIT_REACHED', error: 'blocked' })),
      },
      flags: {
        resolveFlags: vi.fn(async () => ({ rgiDeepModeEnabled: false })),
      },
      audit: {
        persistLineOutcome: persistSpy,
      },
      tenantPolicy: {
        getApprovalWorkflowMode: vi.fn(async () => 'always_review' as const),
      },
    });

    const result = await executeAuthorizedClassification(
      {
        tenantId: 'ten-admin',
        userId: 'user-sa',
        countryCode: 'VE',
        deepMode: true,
        isBatch: true,
        items: [
          { lineId: 'l1', description: 'Bomba centrífuga', originCountry: 'DE', cifValue: 800 },
          { lineId: 'l2', description: 'Válvula de acero', originCountry: 'US', cifValue: 400 },
        ],
        onProgress: (ev) => progressEvents.push(ev),
      },
      deps,
    );

    expect(deps.quota.checkQuota).not.toHaveBeenCalled();
    expect(deps.classifyBatch).toHaveBeenCalledWith(
      expect.any(Array),
      expect.any(Object),
      expect.objectContaining({
        tenantId: 'ten-admin',
        countryCode: 'VE',
        deepMode: false,
      }),
    );
    expect(persistSpy).toHaveBeenCalledTimes(2);
    expect(persistSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'ten-admin',
        userId: 'user-sa',
        countryCode: 'VE',
        provider: 'google',
      }),
    );
    expect(result.lines.map((l) => l.auditMeta)).toEqual([
      { artifactId: 'art-l1', version: 1, datasetVersion: '2026.01', sourceSha256: 'sha-l1' },
      { artifactId: 'art-l2', version: 1, datasetVersion: '2026.01', sourceSha256: 'sha-l2' },
    ]);
    expect(result.approvalWorkflowMode).toBe('always_review');
    expect(result.provider).toBe('google');
    expect(progressEvents).toEqual([]);
  });

  it('throws AuthorizedClassificationError(500, EMPTY_PIPELINE_RESULT) when pipeline returns zero lines', async () => {
    const deps = createDeps({
      classifyBatch: vi.fn(async () => ({
        lines: [],
        stats: {
          totalLines: 0,
          uniqueItems: 0,
          blockedByPreGate: 0,
          tier0Hits: 0,
          tier1Hits: 0,
          tier2Hits: 0,
          webGroundingUsed: 0,
        },
      })),
    });

    const err = await executeAuthorizedClassification(
      {
        tenantId: 'ten-1',
        countryCode: 'VE',
        items: [{ lineId: 'l1', description: 'Sensor inductivo', originCountry: 'DE', cifValue: 120 }],
      },
      deps,
    ).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(AuthorizedClassificationError);
    expect(err).toMatchObject({ status: 500, code: 'EMPTY_PIPELINE_RESULT' });
  });
});
