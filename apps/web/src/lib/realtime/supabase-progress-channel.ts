import {
  BatchProgressEventSchema,
  type BatchProgressEvent,
  type ProgressChannelPort,
} from '@tariffos/agent';

export interface SupabaseBroadcastChannelLike {
  send(payload: {
    type: 'broadcast';
    event: string;
    payload: BatchProgressEvent;
  }): Promise<unknown>;
}

export interface SupabaseRealtimeClientLike {
  channel(name: string): SupabaseBroadcastChannelLike;
  removeChannel?(channel: SupabaseBroadcastChannelLike): Promise<unknown>;
}

export function buildBatchProgressChannelName(filingId: string): string {
  return `batch:${filingId}`;
}

/**
 * Supabase Realtime Broadcast adapter for `ProgressChannelPort`.
 * Broadcasts only non-sensitive progress counters; full manifest data stays
 * behind RLS-protected `GET /api/batch/[filingId]`.
 */
export function createSupabaseProgressChannel(
  client: SupabaseRealtimeClientLike,
): ProgressChannelPort {
  return {
    async publish(rawEvent: BatchProgressEvent): Promise<void> {
      const event = BatchProgressEventSchema.parse(rawEvent);
      const ch = client.channel(buildBatchProgressChannelName(event.filingId));
      try {
        await ch.send({
          type: 'broadcast',
          event: 'progress',
          payload: event,
        });
      } catch {
        // Broadcast failures must never fail durable batch classification
      } finally {
        if (client.removeChannel) {
          await client.removeChannel(ch).catch(() => undefined);
        }
      }
    },
  };
}
