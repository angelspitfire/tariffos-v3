import { defineTool } from 'eve/tools';
import { z } from 'zod';
import { A2UIEnvelopeSchema, type A2UIEnvelope } from '@tariffos/shared-types';
import {
  buildConfirmSpecsComponent,
  SpecConfirmItemSchema,
} from '../lib/confirm-specs-builder';

const ClarificationQuestionSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(2),
  fieldType: z.enum(['select', 'text', 'number']).default('text'),
  options: z.array(z.string().trim().min(1)).optional(),
  placeholder: z.string().optional(),
  unit: z.string().optional(),
});

const DisambiguationOptionSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(2),
  technicalDetail: z.string().trim().min(2),
  suggestedHsHint: z.string().trim().optional(),
});

export const RequestTechnicalClarificationInputSchema = z.object({
  message: z.string().trim().min(4),
  title: z.string().trim().default('Afinemos un par de detalles'),
  mode: z.enum(['questionnaire', 'disambiguation', 'confirm_specs']).default('questionnaire'),
  contextHint: z.string().trim().optional(),
  questions: z.array(ClarificationQuestionSchema).optional(),
  options: z.array(DisambiguationOptionSchema).optional(),
  productName: z.string().trim().min(1).optional(),
  brandModel: z.string().trim().optional(),
  webSearchUsed: z.boolean().optional(),
  specs: z.array(SpecConfirmItemSchema).optional(),
});

export type RequestTechnicalClarificationInput = z.infer<
  typeof RequestTechnicalClarificationInputSchema
>;

export interface RequestTechnicalClarificationResult {
  kind: 'envelope';
  status: 'needs_input';
  mode: 'questionnaire' | 'disambiguation' | 'confirm_specs';
  title: string;
  envelope: A2UIEnvelope;
}

export async function executeRequestTechnicalClarification(
  input: RequestTechnicalClarificationInput,
): Promise<RequestTechnicalClarificationResult> {
  const now = Date.now();
  const isConfirmSpecs = input.mode === 'confirm_specs' && (input.specs?.length ?? 0) > 0;
  const isDisambiguation = input.mode === 'disambiguation' && (input.options?.length ?? 0) > 0;
  const questions = input.questions ?? [];

  const inlineComponents = isConfirmSpecs
    ? [buildConfirmSpecsComponent(input, now)]
    : isDisambiguation
      ? [
          {
            type: 'disambiguation' as const,
            id: `dis-${now}`,
            question: input.title,
            ...(input.contextHint ? { contextHint: input.contextHint } : {}),
            options: input.options ?? [],
          },
        ]
      : questions.length > 0
        ? [
            {
              type: 'questionnaire' as const,
              id: `q-${now}`,
              title: input.title,
              fields: questions.map((q) => ({
                id: q.id,
                label: q.label,
                fieldType: q.fieldType,
                ...(q.options ? { options: q.options } : {}),
                ...(q.placeholder ? { placeholder: q.placeholder } : {}),
                ...(q.unit ? { unit: q.unit } : {}),
              })),
            },
          ]
        : [];

  const envelope = A2UIEnvelopeSchema.parse({
    assistantMessage: input.message,
    classificationStatus: isDisambiguation ? 'needs_disambiguation' : 'needs_details',
    workflowState: 'needs_input',
    inlineComponents,
    canvasComponents: [],
  });

  const resolvedMode = isConfirmSpecs
    ? 'confirm_specs'
    : isDisambiguation
      ? 'disambiguation'
      : 'questionnaire';

  return {
    kind: 'envelope',
    status: 'needs_input',
    mode: resolvedMode,
    title: input.title,
    envelope,
  };
}

export default defineTool({
  description:
    'PHASE 1 (INTAKE & CONFIRMATION): Call this BEFORE classify_item to gather missing merceological details ONE focused question at a time (mode="questionnaire" with 1 select field of 2-5 chips for 1-click answers, or mode="disambiguation"), OR to show an editable confirmation card of web_search specs / final assumptions (mode="confirm_specs" with productName + specs). Ends the turn cleanly without showing a premature verdict.',
  inputSchema: RequestTechnicalClarificationInputSchema,
  endsTurn: true,
  label: {
    start: ({ title }) => `Preparando guía técnica: ${title}`,
    complete: ({ title }) => `Pregunta lista: ${title}`,
  },
  execute: executeRequestTechnicalClarification,
  toModelOutput(output) {
    return {
      type: 'json',
      value: {
        status: output.status,
        mode: output.mode,
        title: output.title,
        message: output.envelope.assistantMessage,
      },
    };
  },
});
