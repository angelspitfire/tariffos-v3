import { getLlmProvider, type Attachment, type LlmProviderPort } from '@tariffos/ai-client';
import { rgiModel } from '@tariffos/env';
import type {
  StructuredExtractionPort,
  VisualDocumentExtractionInput,
} from '../domain/ports/structured-extraction.port.js';
import {
  ExtractedCommercialInvoiceSchema,
  type ExtractedCommercialInvoice,
} from '../lib/document-ingestion/invoice-extraction.schema.js';
import type { RgiLlmRuntimeOverride } from './rgi-llm-adapter.js';

const MAX_INVOICE_TEXT_CHARS = 24_000;
const EXTRACTION_TIMEOUT_MS = 60_000;
const MAX_EXTRACTION_OUTPUT_TOKENS = 4_000;

const STRUCTURED_INVOICE_PROMPT = `You are a customs brokerage commercial-invoice data extractor.
Extract all physical merchandise line items and exact accounting totals matching ExtractedCommercialInvoiceSchema.
Rules:
1. Express EVERY quantity, unitPrice, lineTotal, netWeightKg, internationalFreight, insuranceAmount, discounts, and invoiceGrandTotal as exact base-10 decimal strings (no currency symbols, no commas).
2. Preserve all merceological hints in technicalHints (materialComposition, intendedUse, brandAndModel) and put any vendor HS code in supplierSuggestedHsCode.
3. Use uppercase ISO-2 country codes in originCountryIso2 when visible.
4. Set needsHumanReview=true and explain reviewReason if any line price, quantity, or product description is illegible or ambiguous.`;

export interface AiStructuredExtractionOptions {
  runtimeLlm?: RgiLlmRuntimeOverride;
  provider?: LlmProviderPort;
  supportsNativePdf?: boolean;
}

/** Deterministic in-memory adapter for unit/integration tests without network LLM calls. */
export class InMemoryStructuredExtractionAdapter implements StructuredExtractionPort {
  readonly supportsNativePdf: boolean;
  private readonly textInvoice: ExtractedCommercialInvoice;
  private readonly visualInvoice: ExtractedCommercialInvoice;

  constructor(seed: {
    textInvoice: ExtractedCommercialInvoice;
    visualInvoice?: ExtractedCommercialInvoice;
    supportsNativePdf?: boolean;
  }) {
    this.textInvoice = seed.textInvoice;
    this.visualInvoice = seed.visualInvoice ?? seed.textInvoice;
    this.supportsNativePdf = seed.supportsNativePdf ?? true;
  }

  async extractFromText(_input: { text: string; fileName?: string }): Promise<ExtractedCommercialInvoice> {
    return ExtractedCommercialInvoiceSchema.parse(this.textInvoice);
  }

  async extractFromVisualDocument(
    _input: VisualDocumentExtractionInput,
  ): Promise<ExtractedCommercialInvoice> {
    return ExtractedCommercialInvoiceSchema.parse(this.visualInvoice);
  }
}

function buildVisualAttachments(input: VisualDocumentExtractionInput): Attachment[] {
  if (input.renderedPages && input.renderedPages.length > 0) {
    return input.renderedPages.map((page) => ({
      type: 'inline',
      mimeType: page.mimeType,
      dataUrl: `data:${page.mimeType};base64,${page.base64Data}`,
    }));
  }
  if (input.pdfBytes) {
    const base64 = Buffer.from(input.pdfBytes).toString('base64');
    return [{ type: 'inline', mimeType: 'application/pdf', dataUrl: `data:application/pdf;base64,${base64}` }];
  }
  return [];
}

/**
 * Production `@tariffos/ai-client` adapter implementing `StructuredExtractionPort`
 * for fast Text LLM extraction (Stage 2A) and multimodal VLM fallback (Stage 2B).
 */
export function createAiStructuredExtractionAdapter(
  options: AiStructuredExtractionOptions = {},
): StructuredExtractionPort {
  const provider =
    options.provider ??
    getLlmProvider(
      options.runtimeLlm
        ? { provider: options.runtimeLlm.provider, baseUrl: options.runtimeLlm.baseUrl }
        : undefined,
    );
  const modelId = options.runtimeLlm?.model ?? rgiModel(false);
  const supportsNativePdf = options.supportsNativePdf ?? true;

  return {
    supportsNativePdf,

    async extractFromText({ text, fileName }) {
      return provider.generateJson(
        `${STRUCTURED_INVOICE_PROMPT}\n\nFile: ${fileName ?? 'invoice'}\nText:\n${text.trim().slice(0, MAX_INVOICE_TEXT_CHARS)}`,
        ExtractedCommercialInvoiceSchema,
        {
          model: modelId,
          temperature: 0,
          timeoutMs: EXTRACTION_TIMEOUT_MS,
          maxOutputTokens: MAX_EXTRACTION_OUTPUT_TOKENS,
        },
      );
    },

    async extractFromVisualDocument(input) {
      const attachments = buildVisualAttachments(input);
      return provider.generateJson(
        `${STRUCTURED_INVOICE_PROMPT}\n\nVisual extraction for ${input.fileName ?? 'invoice'} pages [${input.pageNumbers.join(', ')}].`,
        ExtractedCommercialInvoiceSchema,
        {
          model: modelId,
          temperature: 0,
          timeoutMs: EXTRACTION_TIMEOUT_MS,
          maxOutputTokens: MAX_EXTRACTION_OUTPUT_TOKENS,
          ...(attachments.length > 0 ? { attachments } : {}),
        },
      );
    },
  };
}
