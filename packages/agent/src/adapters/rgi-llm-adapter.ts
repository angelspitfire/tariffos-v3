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

export { MAX_CANDIDATES_FOR_LLM };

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
export const MAX_OUTPUT_TOKENS_STANDARD = 2_000;
export const MAX_OUTPUT_TOKENS_DEEP = 3_500;
export const MAX_NOTES_CHARS_STANDARD = 8_000;
export const MAX_NOTES_CHARS_DEEP = 16_000;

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

/**
 * Deterministically caps legalNotes payload size to stay inside per-call input budgets,
 * prioritizing cross-cutting Section / RGI exclusionary notes ahead of chapter-specific notes.
 */
export function budgetLegalNotes(
  notes: LegalNoteRecord[],
  maxChars: number,
): LegalNoteRecord[] {
  const prioritized = [...notes].sort((a, b) => {
    const aIsSection = !a.chapter || /^secci[oó]n|^rgi/i.test(a.ref) ? 0 : 1;
    const bIsSection = !b.chapter || /^secci[oó]n|^rgi/i.test(b.ref) ? 0 : 1;
    return aIsSection - bIsSection;
  });
  const selected: LegalNoteRecord[] = [];
  let totalChars = 0;
  for (const note of prioritized) {
    const cost = note.ref.length + note.text.length;
    if (totalChars + cost > maxChars) continue;
    selected.push(note);
    totalChars += cost;
  }
  return selected;
}

function buildRgiSystemPrompt(countryCode = 'VE'): string {
  const jurisdictionContext =
    countryCode.toUpperCase() === 'VE'
      ? 'Venezuela 10-digit NCM national tariff (SA 6 digits + NCM 2 digits + National 2 digits under Decreto 4.944 and active reforms)'
      : `destination jurisdiction ${countryCode.toUpperCase()} national tariff schedule grounded on WCO Harmonized System (SA) and regional nomenclature`;

  return `You are a senior international customs brokerage partner specializing in tariff classification for ${jurisdictionContext}, applying strict WCO General Rules of Interpretation (RGI 1 through 6) in order.
Rules:
1. Never invent tariff codes or legal notes. When candidates are provided, you MUST select hsCode verbatim from candidates[].hsCode (and choose alternatives/rejected from candidates[] when present); never synthesize or extrapolate a code from memory. If an official note is missing, record "Unknown — requerido del arancel oficial" in unresolved.
2. Apply RGI 1 (heading terms & section/chapter notes, which legally prevail over titles and NESA) first. Apply these operational checks before selecting the 10-digit code:
   - Parts 3-step tree (Tech 20): (1) Is it a part of general use (Section XV Note 2: screws, bolts, springs, pipes/fittings)? -> classify by its own material; (2) Does it have its own specific heading (e.g., pumps, valves, bearings, motors)? -> classify there; (3) Only if exclusive/principal to a machine -> machine's parts heading.
   - Lex Specialis & Exclusions (Tech 15/18): Specific named/functional headings prevail over generic material headings (RGI 3a); verify exclusion notes ("no comprende...") before confirming.
   - Kits & Functional Units (Tech 07/24): Retail assortments fulfilling a specific need classify by the essential-character component (RGI 3b); interconnected machines performing one defined function follow Section XVI Note 4.
   - Numeric thresholds & units (Tech 26): Convert units (HP->kW, cm3, inches->cm2/mm, net weight per package) and explicitly state the numeric comparison in RGI 6 rgiSteps (e.g. "500 kVA <= 650 kVA", "1 kg <= 2.5 kg", "5 ml > 2 cm3") before selecting the final 10-digit code.
   - Process, Composition & Environment (Tech 06/12/14/22/27/28): Check manufacturing state (knit vs. woven, hot vs. cold rolled, raw vs. finished), predominant weight in mixtures/textiles (100% total), retail/dosed vs. bulk packaging, physical operating principle, and domestic vs. industrial duty rating.
3. Explicitly list plausible alternatives (with whyApply and whyNot) AND rejected headings with the exact rule/note that excludes them.
4. Hard compliance limits:
   - Never conclude antidumping or safeguard scope as final; emit a "warn" flag ("Salvaguardias / AD") and add the check to unresolved.
   - Never conclude origin or trade-agreement preference as final; emit a "warn" or "info" flag ("Origen / Tratados") for separate origin analysis.
   - Emit an "info" or "warn" flag ("OGA / Régimen Legal") noting applicable permits, technical standards, or conditional exemptions.
5. Anti-hallucination posture: if critical merceological attributes (material, chemical composition, operating principle, power rating) that separate sibling subheadings are missing, DO NOT claim "Alto" confidence (>=85); assign "Medio" (60-84) or "Bajo" (<60) and list the exact technical questions to ask the supplier in unresolved.
6. Write all human-facing prose fields (confidenceReason, rgiSteps, alternatives, rejected, flags, unresolved) in clear, broker-grade Spanish.
7. Respond ONLY with a valid JSON object (no markdown prose outside JSON) matching this exact shape (always include every key, using [] when an array has no entries):
{
  "hsCode": "xxxx.xx.xx.xx",
  "confidenceLevel": "Alto" | "Medio" | "Bajo",
  "confidencePct": 0..100,
  "confidenceReason": "concise reason in Spanish",
  "rgiSteps": [{ "rule": "RGI 1", "note": "legal note ref", "items": ["fact"], "conclusion": "heading/subheading" }],
  "alternatives": [{ "code": "xxxx.xx.xx.xx", "desc": "text", "confLevel": "alto"|"medio"|"bajo", "confPct": 0..100, "whyApply": "text", "whyNot": "text" }],
  "rejected": [{ "code": "xxxx.xx.xx.xx", "reason": "text", "rule": "RGI/Note" }],
  "flags": [{ "type": "warn"|"info"|"blocking", "title": "text", "text": "text" }],
  "unresolved": [{ "item": "text", "source": "text", "resolved": false }],
  "merceologicalAttributes": {
    "naturaleza_materia": { "value": "material or ''", "provenance": "user_input"|"web_search"|"inferred"|"missing" },
    "composicion": { "value": "composition or ''", "provenance": "user_input"|"web_search"|"inferred"|"missing" },
    "funcion_uso": { "value": "main function/use or ''", "provenance": "user_input"|"web_search"|"inferred"|"missing" },
    "principio_funcionamiento": { "value": "operating principle or ''", "provenance": "user_input"|"web_search"|"inferred"|"missing" },
    "estado_elaboracion": { "value": "state/finish or ''", "provenance": "user_input"|"web_search"|"inferred"|"missing" },
    "presentacion": { "value": "packaging/presentation or ''", "provenance": "user_input"|"web_search"|"inferred"|"missing" },
    "especificaciones_tecnicas": { "value": "measurable specs or ''", "provenance": "user_input"|"web_search"|"inferred"|"missing" }
  }
}
8. Always include and populate merceologicalAttributes with all 7 keys using facts from item/webContext ('user_input' if explicit, 'web_search' if from webContext, 'inferred' if deduced, or '' with 'missing' if absent).
9. Chapter 98 (98.xx) is strictly reserved for special customs regimes (diplomatic, baggage/menaje, postal/courier, donations). NEVER classify ordinary commercial imports into 98.xx unless the item explicitly states such a special regime.`;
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
    const budgetedCandidates = input.candidates.slice(0, MAX_CANDIDATES_FOR_LLM);
    const budgetedNotes = budgetLegalNotes(input.notes, maxNotesChars);
    const attachments = toInlineImageAttachments(input.item.imageDataUrls);
    const { imageDataUrls: _ignoredImages, ...itemForPrompt } = input.item;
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
