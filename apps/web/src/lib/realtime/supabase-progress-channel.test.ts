import { describe, expect, it, vi } from 'vitest';
import {
  buildBatchProgressChannelName,
  createSupabaseProgressChannel,
} from './supabase-progress-channel';

describe('createSupabaseProgressChannel', () => {
  it('broadcasts validated progress events to batch:<filingId> and cleans up channel', async () => {
    const send = vi.fn(async () => 'ok');
    const removeChannel = vi.fn(async () => 'ok');
    const channel = vi.fn(() => ({ send }));

    const port = createSupabaseProgressChannel({ channel, removeChannel });
    await port.publish({
      filingId: 'fil-123',
      stage: 'classifying',
      label: 'Clasificando bloque 1/2',
      completedItems: 5,
      totalItems: 10,
      progressPct: 50,
      ts: 1733140000000,
    });

    expect(channel).toHaveBeenCalledWith(buildBatchProgressChannelName('fil-123'));
    expect(send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'progress',
      payload: expect.objectContaining({ filingId: 'fil-123', stage: 'classifying', progressPct: 50 }),
    });
    expect(removeChannel).toHaveBeenCalledTimes(1);
  });

  it('swallows transient broadcast errors so durable batch steps never fail', async () => {
    const send = vi.fn(async () => {
      throw new Error('Realtime network error');
    });
    const port = createSupabaseProgressChannel({ channel: () => ({ send }) });

    await expect(
      port.publish({
        filingId: 'fil-err',
        stage: 'parsing',
        label: 'Extrayendo…',
        completedItems: 0,
        totalItems: 5,
        progressPct: 5,
        ts: 1733140000000,
      }),
    ).resolves.toBeUndefined();
  });
});
