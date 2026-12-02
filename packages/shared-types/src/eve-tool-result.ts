import { z } from 'zod';
import { A2UICalculatorComponentSchema } from './a2ui-canvas.js';
import { A2UIEnvelopeSchema } from './a2ui-envelope.js';

export const EveEnvelopeToolResultSchema = z.object({
  kind: z.literal('envelope'),
  envelope: A2UIEnvelopeSchema,
});

export const EveCalculatorPatchToolResultSchema = z.object({
  kind: z.literal('calculator_patch'),
  calculatorComponent: A2UICalculatorComponentSchema,
});

export const EveDossierReviewPatchToolResultSchema = z.object({
  kind: z.literal('dossier_review_patch'),
  reviewStatus: z.literal('in_review'),
  hsCode: z.string().optional(),
  reason: z.string().min(1),
  invokedBySkill: z.string().optional(),
  missingFields: z.array(z.string()).optional(),
});

export const EveBatchQueuedToolResultSchema = z.object({
  kind: z.literal('batch_queued'),
  filingId: z.string().min(1),
  fileName: z.string().min(1),
  totalItems: z.number().int().nonnegative(),
  executionMode: z.enum(['inline', 'inngest']).default('inngest'),
  threadId: z.string().min(1).optional(),
});

export const EveToolResultSchema = z.discriminatedUnion('kind', [
  EveEnvelopeToolResultSchema,
  EveCalculatorPatchToolResultSchema,
  EveDossierReviewPatchToolResultSchema,
  EveBatchQueuedToolResultSchema,
]);

export type EveToolResult = z.infer<typeof EveToolResultSchema>;

/**
 * Parses an Eve tool output into a discriminated `EveToolResult`, supporting both
 * explicit `kind`-tagged payloads and legacy un-tagged tool outputs.
 */
export function parseEveToolResult(raw: unknown): EveToolResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  if (typeof record.kind === 'string') {
    const direct = EveToolResultSchema.safeParse(record);
    return direct.success ? direct.data : null;
  }

  if (record.envelope !== undefined) {
    const parsed = EveEnvelopeToolResultSchema.safeParse({
      kind: 'envelope',
      envelope: record.envelope,
    });
    return parsed.success ? parsed.data : null;
  }

  if (record.calculatorComponent !== undefined) {
    const parsed = EveCalculatorPatchToolResultSchema.safeParse({
      kind: 'calculator_patch',
      calculatorComponent: record.calculatorComponent,
    });
    return parsed.success ? parsed.data : null;
  }

  if (record.reviewStatus === 'in_review') {
    const parsed = EveDossierReviewPatchToolResultSchema.safeParse({
      kind: 'dossier_review_patch',
      reviewStatus: 'in_review',
      hsCode: record.hsCode,
      reason: record.reason,
      invokedBySkill: record.invokedBySkill,
      missingFields: record.missingFields,
    });
    return parsed.success ? parsed.data : null;
  }

  return null;
}
