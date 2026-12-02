import type {
  BatchProgressEvent,
  ProgressChannelPort,
  PublishProgressOptions,
} from '@tariffos/agent';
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
 * Preserves existing production Realtime behavior without consuming Supabase Free quota.
 */
export function createInngestProgressChannel(
  realtime?: InngestRealtimePublisher,
): ProgressChannelPort {
  return {
    async publish(event: BatchProgressEvent, options?: PublishProgressOptions): Promise<void> {
      if (!realtime?.publish) return;
      const stepId = options?.stepId ?? `emit-${event.stage}-${event.ts}`;
      try {
        await realtime.publish(stepId, batchChannel(event.filingId).progress, event);
      } catch {
        // Realtime broadcast must never fail durable batch classification
      }
    },
  };
}
