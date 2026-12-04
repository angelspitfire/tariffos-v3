// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  inngestSend: vi.fn(),
  filingFindUnique: vi.fn(),
  filingUpsert: vi.fn(),
  filingUpdateMany: vi.fn(),
  sessionUpdateMany: vi.fn(),
  checkBillingLimit: vi.fn(),
  isSuperAdminUser: vi.fn(),
  executeCloudBatchInline: vi.fn(),
  downloadBatchFileFromStorage: vi.fn(),
  extractBatchItemsFromFile: vi.fn(),
}));

vi.mock('@tariffos/database', () => {
  const mockPrisma = {
    filing: {
      findUnique: mocks.filingFindUnique,
      upsert: mocks.filingUpsert,
      updateMany: mocks.filingUpdateMany,
    },
    classificationSession: {
      updateMany: mocks.sessionUpdateMany,
    },
  };
  return {
    billingService: { checkBillingLimit: mocks.checkBillingLimit },
    prisma: mockPrisma,
    db: {
      forTenant: () => mockPrisma,
      forSystem: () => mockPrisma,
    },
  };
});

import { dispatchBatchJob, type DispatchBatchJobDeps } from '../batch/batch-dispatch.js';

const testDeps: DispatchBatchJobDeps = {
  isSuperAdmin: mocks.isSuperAdminUser,
  sendInngestEvent: mocks.inngestSend,
  executeInline: mocks.executeCloudBatchInline,
  downloadFile: mocks.downloadBatchFileFromStorage,
  extractFile: mocks.extractBatchItemsFromFile,
};

describe('dispatchBatchJob', () => {
  const originalBatchMode = process.env.BATCH_EXECUTION_MODE;

  afterEach(() => {
    vi.clearAllMocks();
    if (originalBatchMode === undefined) delete process.env.BATCH_EXECUTION_MODE;
    else process.env.BATCH_EXECUTION_MODE = originalBatchMode;
  });

  it('defers storageKey extraction to Inngest worker when inngest mode and deferExtraction are enabled', async () => {
    process.env.BATCH_EXECUTION_MODE = 'inngest';
    mocks.checkBillingLimit.mockResolvedValue({ allowed: true });
    mocks.filingFindUnique.mockResolvedValue(null);
    mocks.filingUpsert.mockResolvedValue({ id: 'fil-deferred-1' });
    mocks.sessionUpdateMany.mockResolvedValue({ count: 1 });
    mocks.inngestSend.mockResolvedValue({ ids: ['evt-1'] });

    const res = await dispatchBatchJob(
      {
        filingId: 'fil-deferred-1',
        tenantId: 'tenant-ve',
        userId: 'user-1',
        countryCode: 'VE',
        deepMode: false,
        cloudMode: true,
        storageKey: 'tenant-ve/999-escaneado.pdf',
        fileName: 'escaneado.pdf',
        estimatedItems: 40,
        threadId: 'thr-123',
        eveSessionId: 'wrun_abc',
        deferExtraction: true,
      },
      testDeps,
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.queued).toBe(true);
    expect(res.executionMode).toBe('inngest');
    expect(mocks.downloadBatchFileFromStorage).not.toHaveBeenCalled();
    expect(mocks.filingUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          transactionDetails: expect.objectContaining({
            threadId: 'thr-123',
            eveSessionId: 'wrun_abc',
            fileName: 'escaneado.pdf',
            totalItems: 40,
          }),
        }),
      }),
    );
    expect(mocks.inngestSend).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'filing/batch.requested',
        data: expect.objectContaining({
          filingId: 'fil-deferred-1',
          tenantId: 'tenant-ve',
          storageKey: 'tenant-ve/999-escaneado.pdf',
          fileName: 'escaneado.pdf',
        }),
      }),
    );
  });

  it('rejects cross-tenant storageKey before queuing with 403', async () => {
    process.env.BATCH_EXECUTION_MODE = 'inngest';

    const res = await dispatchBatchJob(
      {
        tenantId: 'tenant-ve',
        countryCode: 'VE',
        deepMode: false,
        cloudMode: true,
        storageKey: 'other-tenant/999-secret.pdf',
        deferExtraction: true,
      },
      testDeps,
    );

    expect(res).toEqual(
      expect.objectContaining({ ok: false, status: 403 }),
    );
    expect(mocks.inngestSend).not.toHaveBeenCalled();
  });

  it('falls back to synchronous storage extraction + inline execution when INNGEST_EVENT_KEY is absent', async () => {
    process.env.BATCH_EXECUTION_MODE = 'inline';
    mocks.checkBillingLimit.mockResolvedValue({ allowed: true });
    mocks.filingFindUnique.mockResolvedValue(null);
    mocks.filingUpsert.mockResolvedValue({ id: 'fil-inline-1' });
    mocks.downloadBatchFileFromStorage.mockResolvedValue(
      new File(['SKU,Descripcion,Origen,CIF\nA-1,Motor 5kW,CN,800'], 'motores.csv', { type: 'text/csv' }),
    );
    mocks.extractBatchItemsFromFile.mockResolvedValue({
      fileName: 'motores.csv',
      extractionMethod: 'deterministic',
      items: [{ lineId: 'line-1', sku: 'A-1', description: 'Motor 5kW', originCountry: 'CN', cifValue: 800 }],
    });
    mocks.executeCloudBatchInline.mockResolvedValue({
      lines: [],
      summary: { totalLines: 1, autoApprovedCount: 1, reviewRequiredCount: 0, blockedCount: 0, totalCifUsd: 800, totalTaxesUsd: 160 },
      envelope: {
        assistantMessage: 'Lote clasificado',
        classificationStatus: 'classified',
        inlineComponents: [],
        canvasComponents: [],
      },
    });

    const res = await dispatchBatchJob(
      {
        filingId: 'fil-inline-1',
        tenantId: 'tenant-ve',
        countryCode: 'VE',
        deepMode: false,
        cloudMode: true,
        storageKey: 'tenant-ve/123-motores.csv',
        fileName: 'motores.csv',
        deferExtraction: true,
      },
      testDeps,
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.queued).toBe(false);
    expect(res.executionMode).toBe('inline');
    expect(mocks.downloadBatchFileFromStorage).toHaveBeenCalledTimes(1);
    expect(mocks.executeCloudBatchInline).toHaveBeenCalledTimes(1);
    expect(mocks.inngestSend).not.toHaveBeenCalled();
  });

  it('bypasses quota for active super_admin users even when isSuperAdmin is omitted (Eve tool path)', async () => {
    process.env.BATCH_EXECUTION_MODE = 'inngest';
    mocks.isSuperAdminUser.mockResolvedValue(true);
    mocks.checkBillingLimit.mockResolvedValue({ allowed: false, reason: 'LIMIT_REACHED' });
    mocks.filingFindUnique.mockResolvedValue(null);
    mocks.filingUpsert.mockResolvedValue({ id: 'fil-sa-1' });
    mocks.inngestSend.mockResolvedValue({ ids: ['evt-sa'] });

    const res = await dispatchBatchJob(
      {
        filingId: 'fil-sa-1',
        tenantId: 'tenant-ve',
        userId: 'super-admin-1',
        countryCode: 'VE',
        deepMode: false,
        cloudMode: true,
        storageKey: 'tenant-ve/1-sa.xlsx',
        fileName: 'sa.xlsx',
        deferExtraction: true,
      },
      testDeps,
    );

    expect(res.ok).toBe(true);
    expect(mocks.inngestSend).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isSuperAdmin: true }),
      }),
    );
  });

  it('marks Filing as Failed and returns error if inngest.send throws (prevents zombie In progress)', async () => {
    process.env.BATCH_EXECUTION_MODE = 'inngest';
    mocks.isSuperAdminUser.mockResolvedValue(false);
    mocks.checkBillingLimit.mockResolvedValue({ allowed: true });
    mocks.filingFindUnique.mockResolvedValue(null);
    mocks.filingUpsert.mockResolvedValue({ id: 'fil-err-1' });
    mocks.filingUpdateMany.mockResolvedValue({ count: 1 });
    mocks.inngestSend.mockRejectedValueOnce(new Error('Inngest unavailable'));

    const res = await dispatchBatchJob(
      {
        filingId: 'fil-err-1',
        tenantId: 'tenant-ve',
        userId: 'user-1',
        countryCode: 'VE',
        deepMode: false,
        cloudMode: true,
        storageKey: 'tenant-ve/2-fail.xlsx',
        fileName: 'fail.xlsx',
        deferExtraction: true,
      },
      testDeps,
    );

    expect(res.ok).toBe(false);
    expect(mocks.filingUpdateMany).toHaveBeenCalledWith({
      where: { id: 'fil-err-1', tenantId: 'tenant-ve' },
      data: { status: 'Failed' },
    });
  });

  it('generates distinct Filing referenceId per filingId when the same fileName is uploaded repeatedly', async () => {
    process.env.BATCH_EXECUTION_MODE = 'inngest';
    mocks.isSuperAdminUser.mockResolvedValue(false);
    mocks.checkBillingLimit.mockResolvedValue({ allowed: true });
    mocks.filingFindUnique.mockResolvedValue(null);
    mocks.filingUpsert.mockResolvedValue({ id: 'batch-1' });
    mocks.inngestSend.mockResolvedValue({ ids: ['evt-1'] });

    await dispatchBatchJob(
      {
        filingId: 'batch-111111',
        tenantId: 'tenant-ve',
        userId: 'user-1',
        countryCode: 'VE',
        deepMode: false,
        cloudMode: true,
        storageKey: 'tenant-ve/1-cotizacion.pdf',
        fileName: 'Cotizacion Yawei R3.pdf',
        deferExtraction: true,
      },
      testDeps,
    );
    await dispatchBatchJob(
      {
        filingId: 'batch-222222',
        tenantId: 'tenant-ve',
        userId: 'user-1',
        countryCode: 'VE',
        deepMode: false,
        cloudMode: true,
        storageKey: 'tenant-ve/2-cotizacion.pdf',
        fileName: 'Cotizacion Yawei R3.pdf',
        deferExtraction: true,
      },
      testDeps,
    );

    const ref1 = mocks.filingUpsert.mock.calls[0]?.[0]?.create?.referenceId as string;
    const ref2 = mocks.filingUpsert.mock.calls[1]?.[0]?.create?.referenceId as string;
    expect(ref1).toBeTruthy();
    expect(ref2).toBeTruthy();
    expect(ref1).not.toBe(ref2);
  });

  it("retries with a disambiguated referenceId when filing.upsert hits P2002 on filings_organization_id_reference_id_key", async () => {
    process.env.BATCH_EXECUTION_MODE = "inngest";
    mocks.isSuperAdminUser.mockResolvedValue(false);
    mocks.checkBillingLimit.mockResolvedValue({ allowed: true });
    mocks.filingFindUnique.mockResolvedValue(null);
    const p2002 = Object.assign(
      new Error("Unique constraint failed on the constraint: `filings_organization_id_reference_id_key`"),
      { code: "P2002", meta: { driverAdapterError: { cause: { constraint: { index: "filings_organization_id_reference_id_key" } } } } },
    );
    mocks.filingUpsert
      .mockRejectedValueOnce(p2002)
      .mockResolvedValueOnce({ id: "batch-collision-1" });
    mocks.inngestSend.mockResolvedValue({ ids: ["evt-1"] });

    const res = await dispatchBatchJob(
      {
        filingId: "batch-collision-1",
        tenantId: "tenant-ve",
        userId: "user-1",
        countryCode: "VE",
        deepMode: false,
        cloudMode: true,
        storageKey: "tenant-ve/1-factura.pdf",
        fileName: "factura.pdf",
        deferExtraction: true,
      },
      testDeps,
    );

    expect(res.ok).toBe(true);
    expect(mocks.filingUpsert).toHaveBeenCalledTimes(2);
    const firstRef = mocks.filingUpsert.mock.calls[0]?.[0]?.create?.referenceId as string;
    const secondRef = mocks.filingUpsert.mock.calls[1]?.[0]?.create?.referenceId as string;
    expect(secondRef).not.toBe(firstRef);
    expect(secondRef.startsWith(firstRef)).toBe(true);
  });
});
