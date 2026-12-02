// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  downloadBatchFileFromStorage: vi.fn(),
  extractBatchItemsFromFile: vi.fn(),
  checkTenantQuota: vi.fn(),
}));

vi.mock('@/lib/agent/cloud-session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/agent/cloud-session')>();
  return {
    ...actual,
    checkTenantQuota: mocks.checkTenantQuota,
  };
});

vi.mock('@/lib/inngest/batch-storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/inngest/batch-storage')>();
  return {
    ...actual,
    downloadBatchFileFromStorage: mocks.downloadBatchFileFromStorage,
  };
});

vi.mock('@/lib/inngest/batch-file-extractor', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/inngest/batch-file-extractor')>();
  return {
    ...actual,
    extractBatchItemsFromFile: mocks.extractBatchItemsFromFile,
  };
});

import {
  classifyInvoiceBatchFn,
  resolveBatchItemsForWorker,
  verifyDeferredWorkerQuota,
} from './functions';

describe('resolveBatchItemsForWorker', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('downloads and extracts items from storageKey when pre-parsed items are omitted', async () => {
    mocks.downloadBatchFileFromStorage.mockResolvedValue(
      new File(['%PDF'], 'scan.pdf', { type: 'application/pdf' }),
    );
    mocks.extractBatchItemsFromFile.mockResolvedValue({
      fileName: 'scan.pdf',
      extractionMethod: 'llm_vl',
      items: [{ lineId: 'line-1', description: 'Válvula solenoide 24V', originCountry: 'CN', cifValue: 450 }],
      documentMeta: { documentReference: 'INV-900' },
    });

    const resolved = await resolveBatchItemsForWorker({
      filingId: 'fil-1',
      tenantId: 'tenant-ve',
      countryCode: 'VE',
      deepMode: false,
      storageKey: 'tenant-ve/900-scan.pdf',
      fileName: 'scan.pdf',
    });

    expect(mocks.downloadBatchFileFromStorage).toHaveBeenCalledWith(
      'tenant-ve/900-scan.pdf',
      'tenant-ve',
      'scan.pdf',
    );
    expect(resolved.items).toHaveLength(1);
    expect(resolved.fileName).toBe('scan.pdf');
    expect(resolved.documentMeta).toEqual({ documentReference: 'INV-900' });
  });

  it('re-checks real parsed item quota when extraction was deferred via storageKey', async () => {
    mocks.checkTenantQuota.mockResolvedValueOnce({ allowed: false, reason: 'LIMIT_REACHED' });

    const check = await verifyDeferredWorkerQuota({
      filingId: 'fil-q-1',
      tenantId: 'tenant-ve',
      countryCode: 'VE',
      deepMode: false,
      storageKey: 'tenant-ve/huge.xlsx',
      itemCount: 500,
    });

    expect(mocks.checkTenantQuota).toHaveBeenCalledWith('tenant-ve', {
      requestedCount: 500,
      isBatch: true,
    });
    expect(check.allowed).toBe(false);
    expect(check.error).toBeTruthy();
  });

  it('keeps classifyInvoiceBatchFn concurrency limits within Inngest plan limit (<= 5)', () => {
    const opts = classifyInvoiceBatchFn.opts as { concurrency?: Array<{ limit: number }> };
    expect(opts.concurrency).toBeDefined();
    for (const rule of opts.concurrency ?? []) {
      expect(rule.limit).toBeLessThanOrEqual(5);
    }
  });
});
