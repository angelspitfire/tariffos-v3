import type { ExtractedCommercialInvoice } from '../../lib/document-ingestion/invoice-extraction.schema.js';

export interface RenderedPdfPage {
  pageNumber: number;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  base64Data: string;
}

/**
 * Hexagonal port for rendering selected PDF pages to 150-200 DPI images
 * when the configured VLM does not accept native `application/pdf` input.
 */
export interface PdfPageRendererPort {
  renderPagesToImages(pdfBytes: Uint8Array, pageNumbers: number[]): Promise<RenderedPdfPage[]>;
}

export interface VisualDocumentExtractionInput {
  fileName?: string;
  pageNumbers: number[];
  pdfBytes?: Uint8Array;
  renderedPages?: RenderedPdfPage[];
}

/**
 * Hexagonal port for structured commercial invoice extraction via fast Text LLM
 * (Stage 2A) or multimodal VLM fallback (Stage 2B).
 */
export interface StructuredExtractionPort {
  readonly supportsNativePdf: boolean;
  extractFromText(input: { text: string; fileName?: string }): Promise<ExtractedCommercialInvoice>;
  extractFromVisualDocument(
    input: VisualDocumentExtractionInput,
  ): Promise<ExtractedCommercialInvoice>;
}
