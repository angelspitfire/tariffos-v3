import { describe, expect, it } from 'vitest';
import {
  BatchProgressEventSchema,
  InMemoryProgressChannel,
} from './progress-channel.port.js';

describe('ProgressChannelPort', () => {
  it('validates and records progress events via InMemoryProgressChannel', async () => {
    const channel = new InMemoryProgressChannel();
    await channel.publish({
      filingId: 'fil-1',
      stage: 'classifying',
      label: 'Clasificando bloque 1/3',
      completedItems: 10,
      totalItems: 30,
      progressPct: 33,
      chunkIndex: 0,
      totalChunks: 3,
      ts: 1733140000000,
    });

    expect(channel.events).toHaveLength(1);
    expect(channel.events[0]?.stage).toBe('classifying');
    expect(() =>
      BatchProgressEventSchema.parse({
        filingId: '',
        stage: 'invalid',
        label: '',
        completedItems: -1,
        totalItems: 0,
        progressPct: 120,
        ts: 0,
      }),
    ).toThrow();
  });
});
