// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { WorkspaceThread } from './types';
import { attachLiveFilingsToThreads } from './thread-filing-hydration';

const BASE_THREAD: WorkspaceThread = {
  id: 'thr-1',
  title: 'Factura 50 ítems',
  jurisdictionId: 've-seniat',
  status: 'regular',
  eveSessionId: 'wrun_1',
  messagesLoaded: true,
  messages: [],
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

describe('attachLiveFilingsToThreads', () => {
  it('hydrates recent Completed filings whose msg-batch-<id> has not yet been merged into the thread', () => {
    const [hydrated] = attachLiveFilingsToThreads(
      [BASE_THREAD],
      [{ id: 'thr-1', filingId: 'fil-done-1' }],
      [
        {
          id: 'fil-done-1',
          referenceId: 'factura-50.xlsx',
          status: 'Completed',
          transactionDetails: { eveSessionId: 'wrun_1', fileName: 'factura-50.xlsx', totalItems: 50 },
        },
      ],
    );

    expect(hydrated?.activeBatchJob).toEqual({
      filingId: 'fil-done-1',
      fileName: 'factura-50.xlsx',
      totalItems: 50,
      status: 'Completed',
    });
  });

  it('skips Completed filings when msg-batch-<id> is already present in loaded thread messages', () => {
    const settledThread: WorkspaceThread = {
      ...BASE_THREAD,
      messages: [
        {
          id: 'msg-batch-fil-done-1',
          role: 'assistant',
          text: 'Clasificación completada',
          createdAt: '2026-12-01T10:05:00Z',
          jurisdictionId: 've-seniat',
        },
      ],
    };

    const [hydrated] = attachLiveFilingsToThreads(
      [settledThread],
      [{ id: 'thr-1', filingId: 'fil-done-1' }],
      [
        {
          id: 'fil-done-1',
          referenceId: 'factura-50.xlsx',
          status: 'Completed',
          transactionDetails: { eveSessionId: 'wrun_1', fileName: 'factura-50.xlsx', totalItems: 50 },
        },
      ],
    );

    expect(hydrated?.activeBatchJob).toBeUndefined();
  });
});
