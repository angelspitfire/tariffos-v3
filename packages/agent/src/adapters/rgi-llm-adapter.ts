import { getLlmProvider, type Attachment, type LlmProvider } from '@tariffos/ai-client';
import { rgiModel } from '@tariffos/env';
import { z } from 'zod';
import {
  AttributeProvenanceSchema,
  ClassificationAlternativeSchema,
  ComplianceFlagSchema,
  RejectedAlternativeSchema,
  RgiStepSchema,
  UnresolvedItemSchema,
} from '@tariffos/shared-types';
import {
  MAX_CANDIDATES_FOR_LLM,
  type InvoiceItemInput,
  type LegalNoteRecord,
  type RgiModelOutput,
  type TariffCandidateRecord,
} from '../lib/pipeline/types.js';
import {
  budgetLegalNotes,
  buildRgiSystemPrompt,
  formatCandidatesForRgiPrompt,
  MAX_NOTES_CHARS_DEEP,
  MAX_NOTES_CHARS_STANDARD,
} from './rgi-prompt.js';

export {
  budgetLegalNotes,
  MAX_CANDIDATES_FOR_LLM,
  MAX_NOTES_CHARS_DEEP,
  MAX_NOTES_CHARS_STANDARD,
};

const defaultEmptyArray = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.array(itemSchema).nullish().transform((val) => val ?? []);

const MerceologicalEntrySchema = z.object({
  value: z.string().nullish().transform((v) => v ?? ''),
  provenance: AttributeProvenanceSchema.nullish()
    .catch('inferred')
    .transform((v) => v ?? 'inferred'),
});

const MerceologicalAttributesSchema = z
  .object({
    naturaleza_materia: MerceologicalEntrySchema.nullish(),
    composicion: MerceologicalEntrySchema.nullish(),
    funcion_uso: MerceologicalEntrySchema.nullish(),
    principio_funcionamiento: MerceologicalEntrySchema.nullish(),
    estado_elaboracion: MerceologicalEntrySchema.nullish(),
    presentacion: MerceologicalEntrySchema.nullish(),
    especificaciones_tecnicas: MerceologicalEntrySchema.nullish(),
  })
  .transform((obj) => {
    const out: Record<string, { value: string; provenance: z.infer<typeof AttributeProvenanceSchema> }> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v && v.value.trim().length > 0) out[k] = { value: v.value.trim(), provenance: v.provenance };
    }
    return out;
  });

export const RgiResponseSchema = z.object({
  hsCode: z.string(),
  confidenceLevel: z.enum(['Alto', 'Medio', 'Bajo']),
  confidencePct: z.number().min(0).max(100),
  confidenceReason: z.string(),
  rgiSteps: z.array(RgiStepSchema),
  alternatives: defaultEmptyArray(ClassificationAlternativeSchema),
  rejected: defaultEmptyArray(RejectedAlternativeSchema),
  flags: defaultEmptyArray(ComplianceFlagSchema),
  unresolved: defaultEmptyArray(UnresolvedItemSchema),
  merceologicalAttributes: MerceologicalAttributesSchema.nullish().transform((v) => v ?? undefined),
});

const RGI_TIMEOUT_MS = 90_000;
const MAX_INLINE_IMAGES = 2;
const IMAGE_DATA_URL_PATTERN = /^data:(image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]+$/i;
export const MAX_OUTPUT_TOKENS_STANDARD = 4_000;
export const MAX_OUTPUT_TOKENS_DEEP = 6_000;

/** Extracts valid inline image attachments (`png`/`jpeg`/`webp` base64 data URLs) up to cap. */
export function toInlineImageAttachments(imageDataUrls?: string[]): Attachment[] {
  if (!imageDataUrls?.length) return [];
  const attachments: Attachment[] = [];
  for (const url of imageDataUrls) {
    const trimmed = url.trim();
    const match = IMAGE_DATA_URL_PATTERN.exec(trimmed);
    if (!match?.[1]) continue;
    attachments.push({
      type: 'inline',
      dataUrl: trimmed,
      mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
    });
    if (attachments.length >= MAX_INLINE_IMAGES) break;
  }
  return attachments;
}

export interface RgiLlmRuntimeOverride {
  provider: LlmProvider;
  model: string;
  deepModel?: string;
  baseUrl?: string;
}

export interface RgiLlmInput {
  item: InvoiceItemInput;
  candidates: TariffCandidateRecord[];
  notes: LegalNoteRecord[];
  webContext?: string;
  deepMode: boolean;
  countryCode?: string;
  correctionFeedback?: string;
}

/**
 * Factory for Tier 2 RGI 1->6 reasoning runner with an optional runtime LLM override.
 */
export function createRgiLlmRunner(runtimeLlm?: RgiLlmRuntimeOverride) {
  return async function runRgi(input: RgiLlmInput): Promise<RgiModelOutput> {
    const provider = getLlmProvider(
      runtimeLlm ? { provider: runtimeLlm.provider, baseUrl: runtimeLlm.baseUrl } : undefined,
    );
    const modelId = runtimeLlm
      ? input.deepMode
        ? (runtimeLlm.deepModel ?? runtimeLlm.model)
        : runtimeLlm.model
      : rgiModel(input.deepMode);

    const maxOutputTokens = input.deepMode ? MAX_OUTPUT_TOKENS_DEEP : MAX_OUTPUT_TOKENS_STANDARD;
    const maxNotesChars = input.deepMode ? MAX_NOTES_CHARS_DEEP : MAX_NOTES_CHARS_STANDARD;
    const budgetedCandidates = formatCandidatesForRgiPrompt(input.candidates, MAX_CANDIDATES_FOR_LLM);
    const budgetedNotes = budgetLegalNotes(input.notes, maxNotesChars);
    const attachments = toInlineImageAttachments(input.item.imageDataUrls);
    const { imageDataUrls: _ignoredImages, ...rawItem } = input.item;
    const itemForPrompt = {
      ...rawItem,
      originCountry: input.item.originCountry.trim() || 'No especificado',
    };
    let capturedUsage: { inputTokens: number; outputTokens: number } | undefined;

    const result = await provider.generateJson(
      `${buildRgiSystemPrompt(input.countryCode)}\n\nInput:\n${JSON.stringify({
        countryCode: input.countryCode ?? 'VE',
        item: itemForPrompt,
        attachedImagesCount: attachments.length,
        webContext: input.webContext ?? null,
        candidates: budgetedCandidates,
        legalNotes: budgetedNotes,
        deepMode: input.deepMode,
        ...(input.correctionFeedback ? { correctionFeedback: input.correctionFeedback } : {}),
      })}`,
      RgiResponseSchema,
      {
        model: modelId,
        temperature: 0,
        timeoutMs: RGI_TIMEOUT_MS,
        maxOutputTokens,
        ...(attachments.length > 0 ? { attachments } : {}),
        onUsage: (usage) => {
          capturedUsage = usage;
        },
      },
    );

    return {
      ...result,
      modelUsed: modelId,
      ...(capturedUsage ? { tokenUsage: capturedUsage } : {}),
    };
  };
}

/**
 * Hexagonal adapter for Tier 2 RGI 1->6 reasoning via @tariffos/ai-client.
 */
export const runRgiWithLlm = createRgiLlmRunner();
