import {
  BatchProgressEventSchema,
  BatchProgressStageSchema,
  type BatchProgressEvent,
  type BatchProgressStage,
} from '@tariffos/agent';
import { channel } from 'inngest/realtime';

export {
  BatchProgressEventSchema,
  BatchProgressStageSchema,
  type BatchProgressEvent,
  type BatchProgressStage,
};

/** Per-filing Inngest v4 Realtime channel for live invoice batch progress. */
export const batchChannel = channel({
  name: (filingId: string) => `batch:${filingId}`,
  topics: {
    progress: {
      schema: BatchProgressEventSchema,
    },
  },
});
