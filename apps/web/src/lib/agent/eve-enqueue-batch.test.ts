// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  resolveToolTenantId: vi.fn(),
  dispatchBatchJob: vi.fn(),
  isCloudModeEnabled: vi.fn(),
}));

vi.mock('../../../../../agent/lib/tenant-auth', () => ({
  resolveToolTenantId: mocks.resolveToolTenantId,
}));

vi.mock('@/lib/runtime-config', () => ({
  isCloudModeEnabled: mocks.isCloudModeEnabled,
}));

vi.mock('@/lib/inngest/batch-dispatch', () => ({
  dispatchBatchJob: mocks.dispatchBatchJob,
}));

import enqueueBatchTool, { executeEnqueueInvoiceBatch } from '../../../../../agent/tools/enqueue_invoice_batch';

describe('Eve enqueue_invoice_batch tool', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('queues heavy or scanned attachments through dispatchBatchJob and returns batch_queued', async () => {
    mocks.resolveToolTenantId.mockResolvedValue('tenant-ve');
    mocks.isCloudModeEnabled.mockReturnValue(true);
    mocks.dispatchBatchJob.mockResolvedValue({
      ok: true,
      status: 202,
      filingId: 'fil-q-1',
      queued: true,
      executionMode: 'inngest',
      totalItems: 84,
      fileName: 'factura-84.xlsx',
    });

    const gen = executeEnqueueInvoiceBatch(
      {
        storageKey: 'tenant-ve/123-factura-84.xlsx',
        fileName: 'factura-84.xlsx',
        countryCode: 'VE',
        deepMode: false,
        estimatedItems: 84,
      },
      { sessionId: 'wrun_123', auth: { current: { principalId: 'user-1', authenticator: 'supabase' } } },
    );

    const results = [];
    for await (const step of gen) results.push(step);
    const last = results[results.length - 1];

    expect(mocks.dispatchBatchJob).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-ve',
        userId: 'user-1',
        storageKey: 'tenant-ve/123-factura-84.xlsx',
        fileName: 'factura-84.xlsx',
        eveSessionId: 'wrun_123',
        estimatedItems: 84,
        deferExtraction: true,
      }),
    );
    expect(last?.kind).toBe('batch_queued');
    expect(last?.filingId).toBe('fil-q-1');

    const modelOut = await enqueueBatchTool.toModelOutput!(last!, {
      callId: 'tc-1',
      toolName: 'enqueue_invoice_batch',
      getSandbox: async () => undefined,
      defaultModelOutput: (o) => ({ type: 'json', value: o as null }),
    });
    expect(modelOut).toEqual({
      type: 'json',
      value: expect.objectContaining({
        queued: true,
        filingId: 'fil-q-1',
        totalItems: 84,
      }),
    });
  });

  it('returns an inline envelope immediately when dispatchBatchJob runs in inline fallback mode', async () => {
    mocks.resolveToolTenantId.mockResolvedValue('tenant-ve');
    mocks.isCloudModeEnabled.mockReturnValue(true);
    mocks.dispatchBatchJob.mockResolvedValue({
      ok: true,
      status: 200,
      filingId: 'fil-in-1',
      queued: false,
      executionMode: 'inline',
      totalItems: 30,
      fileName: 'local-30.csv',
      envelope: {
        assistantMessage: 'Lote clasificado',
        classificationStatus: 'classified',
        inlineComponents: [],
        canvasComponents: [],
      },
    });

    const gen = executeEnqueueInvoiceBatch(
      {
        sourceText: 'SKU,Descripcion\nA,Item 1',
        fileName: 'local-30.csv',
        countryCode: 'VE',
        deepMode: false,
      },
      { sessionId: 'wrun_local', auth: { current: { principalId: 'user-1', authenticator: 'local-dev' } } },
    );

    const results = [];
    for await (const step of gen) results.push(step);
    const last = results[results.length - 1];

    expect(last?.kind).toBe('envelope');
    expect(last?.envelope?.classificationStatus).toBe('classified');
  });
});
