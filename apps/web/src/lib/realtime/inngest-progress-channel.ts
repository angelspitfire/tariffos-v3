import type { BatchProgressEvent, ProgressChannelPort } from '@tariffos/agent';
import { batchChannel } from '@/lib/inngest/channels';

export interface InngestRealtimePublisher {
  publish?: (
    stepId: string,
    topic: ReturnType<typeof batchChannel>['progress'],
    data: BatchProgressEvent,
  ) => Promise<unknown>;
}

/**
 * Default Inngest v4 Realtime adapter for `ProgressChannelPort`.
 * Derives deterministic Inngest `stepId` internally without leaking workflow mechanics into domain ports.
 */
export function createInngestProgressChannel(
  realtime?: InngestRealtimePublisher,
): ProgressChannelPort {
  const seenCounts = new Map<string, number>();

  return {
    async publish(event: BatchProgressEvent): Promise<void> {
      if (!realtime?.publish) return;
      const baseKey =
        event.stage === 'classifying' && event.chunkIndex !== undefined
          ? `emit-chunk-${event.chunkIndex}`
          : event.stage === 'failed'
            ? 'emit-failed'
            : `emit-${event.stage}`;
      const count = (seenCounts.get(baseKey) ?? 0) + 1;
      seenCounts.set(baseKey, count);
      const stepId = count === 1 ? baseKey : `${baseKey}-${count}`;

      try {
        await realtime.publish(stepId, batchChannel(event.filingId).progress, event);
      } catch {
        // Realtime broadcast must never fail durable batch classification
      }
    },
  };
}
