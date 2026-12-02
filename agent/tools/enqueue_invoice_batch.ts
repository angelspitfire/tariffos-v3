import { defineTool, type ToolContext } from 'eve/tools';
import { z } from 'zod';
import { A2UIEnvelopeSchema, type A2UIEnvelope } from '@tariffos/shared-types';
import { resolveToolTenantId, type MinimalSessionAuth } from '../lib/tenant-auth';

export const EnqueueInvoiceBatchInputSchema = z.object({
  storageKey: z.string().trim().min(3).optional(),
  sourceText: z.string().trim().min(2).optional(),
  fileName: z.string().trim().min(1).default('factura-adjunta'),
  countryCode: z.string().trim().default('VE'),
  deepMode: z.boolean().default(false),
  estimatedItems: z.number().int().nonnegative().optional(),
});

export type EnqueueInvoiceBatchInput = z.infer<typeof EnqueueInvoiceBatchInputSchema>;

export interface EnqueueInvoiceBatchSnapshot {
  phase: string;
  kind?: 'batch_queued' | 'envelope';
  filingId?: string;
  fileName: string;
  totalItems: number;
  executionMode?: 'inline' | 'inngest' | 'offline';
  envelope?: A2UIEnvelope | null;
  error?: string;
}

export async function* executeEnqueueInvoiceBatch(
  input: EnqueueInvoiceBatchInput,
  options?: { sessionId?: string; auth?: MinimalSessionAuth },
): AsyncGenerator<EnqueueInvoiceBatchSnapshot, void, unknown> {
  if (!input.storageKey && !input.sourceText) {
    yield {
      phase: 'Falta archivo o texto para encolar el lote',
      fileName: input.fileName,
      totalItems: 0,
      error: 'Proporciona storageKey o sourceText de la factura para procesarla en segundo plano.',
    };
    return;
  }

  yield {
    phase: `Encolando ${input.fileName} en motor de clasificación…`,
    fileName: input.fileName,
    totalItems: input.estimatedItems ?? 0,
  };

  const [{ dispatchBatchJob }, { isCloudModeEnabled }] = await Promise.all([
    import('../../apps/web/src/lib/inngest/batch-dispatch'),
    import('../../apps/web/src/lib/runtime-config'),
  ]);

  const tenantId = await resolveToolTenantId(options?.auth);
  const cloudMode = isCloudModeEnabled() && tenantId !== 'eve-local-dev';
  const result = await dispatchBatchJob({
    tenantId,
    userId: options?.auth?.current?.principalId,
    countryCode: input.countryCode,
    deepMode: input.deepMode,
    cloudMode,
    storageKey: input.storageKey,
    sourceText: input.sourceText,
    fileName: input.fileName,
    estimatedItems: input.estimatedItems,
    eveSessionId: options?.sessionId,
    deferExtraction: true,
  });

  if (!result.ok) {
    yield {
      phase: `No se pudo encolar ${input.fileName}`,
      fileName: input.fileName,
      totalItems: 0,
      error: result.error,
    };
    return;
  }

  if (!result.queued && result.envelope) {
    const envelope = A2UIEnvelopeSchema.parse(result.envelope);
    yield {
      kind: 'envelope',
      phase: `Lote ${result.fileName ?? input.fileName} procesado (${result.totalItems} ítems)`,
      filingId: result.filingId,
      fileName: result.fileName ?? input.fileName,
      totalItems: result.totalItems,
      executionMode: result.executionMode,
      envelope,
    };
    return;
  }

  yield {
    kind: 'batch_queued',
    phase: `Lote ${result.fileName ?? input.fileName} en proceso en segundo plano`,
    filingId: result.filingId,
    fileName: result.fileName ?? input.fileName,
    totalItems: result.totalItems,
    executionMode: result.executionMode,
  };
}

export default defineTool({
  description:
    'Enqueue a heavy invoice/manifest (>25 items), large file, or scanned/image PDF with a storageKey into the durable Inngest background classifier bound to the current chat session. Never block on large spreadsheets or scanned PDFs; enqueue and return immediately.',
  inputSchema: EnqueueInvoiceBatchInputSchema,
  async *execute(
    input: EnqueueInvoiceBatchInput,
    ctx: ToolContext,
  ): AsyncGenerator<EnqueueInvoiceBatchSnapshot, void, unknown> {
    yield* executeEnqueueInvoiceBatch(input, {
      sessionId: ctx.session.id,
      auth: ctx.session.auth,
    });
  },
  label: {
    start: ({ fileName }) => `Preparando lote en segundo plano (${fileName})…`,
    delta: (_input, partial) => partial.phase,
    complete: (_input, output) =>
      output.error ? `Error al encolar: ${output.fileName}` : output.phase,
  },
  toModelOutput(output) {
    if (output.error) {
      return { type: 'error-text', value: output.error };
    }
    if (output.kind === 'envelope' && output.envelope) {
      const batch = output.envelope.canvasComponents.find((c) => c.type === 'batch_manifest');
      return {
        type: 'json',
        value: {
          uiCanvasShown: true,
          queued: false,
          filingId: output.filingId,
          fileName: output.fileName,
          totalItems: output.totalItems,
          needsReviewCount: batch?.items.filter((i) => i.status === 'needs_review').length ?? 0,
        },
      };
    }
    return {
      type: 'json',
      value: {
        queued: true,
        backgroundJobStarted: true,
        filingId: output.filingId,
        fileName: output.fileName,
        totalItems: output.totalItems,
      },
    };
  },
});
