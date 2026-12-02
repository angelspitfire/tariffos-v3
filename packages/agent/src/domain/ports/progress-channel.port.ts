import { z } from 'zod';

export const BatchProgressStageSchema = z.enum([
  'queued',
  'parsing',
  'deduplicating',
  'classifying',
  'persisting',
  'completed',
  'failed',
]);

export const BatchProgressEventSchema = z.object({
  filingId: z.string().trim().min(1),
  stage: BatchProgressStageSchema,
  label: z.string(),
  completedItems: z.number().int().nonnegative(),
  totalItems: z.number().int().nonnegative(),
  progressPct: z.number().min(0).max(100),
  chunkIndex: z.number().int().nonnegative().optional(),
  totalChunks: z.number().int().nonnegative().optional(),
  error: z.string().optional(),
  ts: z.number(),
});

export type BatchProgressStage = z.infer<typeof BatchProgressStageSchema>;
export type BatchProgressEvent = z.infer<typeof BatchProgressEventSchema>;

export interface PublishProgressOptions {
  stepId?: string;
}

/**
 * Provider-agnostic hexagonal port for streaming durable workflow progress
 * (implemented by Inngest Realtime, Supabase Realtime Broadcast, or SSE).
 */
export interface ProgressChannelPort {
  publish(event: BatchProgressEvent, options?: PublishProgressOptions): Promise<void>;
}

/** Deterministic in-memory adapter for unit tests and offline mode. */
export class InMemoryProgressChannel implements ProgressChannelPort {
  public readonly events: BatchProgressEvent[] = [];

  async publish(event: BatchProgressEvent): Promise<void> {
    this.events.push(BatchProgressEventSchema.parse(event));
  }
}
