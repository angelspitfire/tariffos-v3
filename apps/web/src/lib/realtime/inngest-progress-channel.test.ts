import { describe, expect, it, vi } from 'vitest';
import { createInngestProgressChannel } from './inngest-progress-channel';

describe('createInngestProgressChannel', () => {
  it('derives deterministic unique Inngest stepIds internally without exposing stepId on ProgressChannelPort', async () => {
    const publish = vi.fn().mockResolvedValue(undefined);
    const channel = createInngestProgressChannel({ publish });

    await channel.publish({
      filingId: 'fil-1',
      stage: 'parsing',
      label: 'Extrayendo',
      completedItems: 0,
      totalItems: 10,
      progressPct: 5,
      ts: 1,
    });
    await channel.publish({
      filingId: 'fil-1',
      stage: 'classifying',
      label: 'Bloque 1/2',
      completedItems: 5,
      totalItems: 10,
      progressPct: 50,
      chunkIndex: 1,
      totalChunks: 2,
      ts: 2,
    });
    await channel.publish({
      filingId: 'fil-1',
      stage: 'completed',
      label: 'Listo',
      completedItems: 10,
      totalItems: 10,
      progressPct: 100,
      ts: 3,
    });

    expect(publish).toHaveBeenCalledTimes(3);
    expect(publish.mock.calls[0]?.[0]).toBe('emit-parsing');
    expect(publish.mock.calls[1]?.[0]).toBe('emit-chunk-1');
    expect(publish.mock.calls[2]?.[0]).toBe('emit-completed');
  });
});
