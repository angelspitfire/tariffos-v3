import { describe, expect, it, vi } from 'vitest';
import type {
  PdfPageRendererPort,
  StructuredExtractionPort,
} from '../../domain/ports/structured-extraction.port.js';
import type { ExtractedCommercialInvoice } from './invoice-extraction.schema.js';
import { runDocumentIngestionPipeline } from './document-ingestion-pipeline.js';

function validInvoice(lineTotal = '100.00', grandTotal = '110.00', pageNumber = 1): ExtractedCommercialInvoice {
  return {
    documentType: 'COMMERCIAL_INVOICE',
    currencyCode: 'USD',
    incoterm: 'FOB',
    totals: {
      internationalFreight: '10.00',
      insuranceAmount: '0',
      discounts: '0',
      invoiceGrandTotal: grandTotal,
    },
    lines: [
      {
        lineNumber: 1,
        pageNumber,
        description: 'Centrifugal pump 2HP 220V',
        quantity: '2',
        unitCode: 'u',
        unitPrice: '50.00',
        lineTotal,
        needsHumanReview: false,
      },
    ],
  };
}

describe('runDocumentIngestionPipeline', () => {
  it('uses fast Text LLM path when PDF text is clean and math reconciles', async () => {
    const extraction: StructuredExtractionPort = {
      supportsNativePdf: true,
      extractFromText: vi.fn(async () => validInvoice()),
      extractFromVisualDocument: vi.fn(async () => validInvoice()),
    };

    const result = await runDocumentIngestionPipeline(
      { pageTexts: ['Clean commercial invoice text '.repeat(10)], fileName: 'inv.pdf' },
      { extraction },
    );

    expect(result.extractionPath).toBe('text_llm');
    expect(extraction.extractFromText).toHaveBeenCalledTimes(1);
    expect(extraction.extractFromVisualDocument).not.toHaveBeenCalled();
    expect(result.mathVerification.mathReconciled).toBe(true);
    expect(result.requiresHitlReview).toBe(false);
    expect(result.allocatedCharges[0]?.allocatedFreight).toBe('10.00');
  });

  it('escalates to VLM fallback when Stage 3 math fails on Text LLM output', async () => {
    const corruptedTextInvoice = validInvoice('180.00', '110.00'); // 2*50 != 180
    const extraction: StructuredExtractionPort = {
      supportsNativePdf: true,
      extractFromText: vi.fn(async () => corruptedTextInvoice),
      extractFromVisualDocument: vi.fn(async () => validInvoice()),
    };

    const result = await runDocumentIngestionPipeline(
      {
        pageTexts: ['Clean text with mangled columns '.repeat(10)],
        pdfBytes: new Uint8Array([1, 2, 3]),
        fileName: 'mangled.pdf',
      },
      { extraction },
    );

    expect(result.extractionPath).toBe('vlm_fallback');
    expect(extraction.extractFromText).toHaveBeenCalledTimes(1);
    expect(extraction.extractFromVisualDocument).toHaveBeenCalledTimes(1);
    expect(result.mathVerification.mathReconciled).toBe(true);
    expect(result.requiresHitlReview).toBe(false);
  });

  it('skips Text LLM on sparse scanned PDFs and processes VLM in 5-page windows via PdfPageRendererPort', async () => {
    const pageTexts = Array.from({ length: 7 }, () => 'scan'); // 7 sparse pages -> 2 windows: [1..5], [6..7]
    const renderer: PdfPageRendererPort = {
      renderPagesToImages: vi.fn(async (_bytes: Uint8Array, pageNumbers: number[]) =>
        pageNumbers.map((p: number) => ({
          pageNumber: p,
          mimeType: 'image/png' as const,
          base64Data: `img-${p}`,
        })),
      ),
    };
    const extraction: StructuredExtractionPort = {
      supportsNativePdf: false,
      extractFromText: vi.fn(async () => validInvoice()),
      extractFromVisualDocument: vi.fn(async ({ pageNumbers }) =>
        validInvoice('100.00', '210.00', pageNumbers[0] ?? 1),
      ),
    };

    const result = await runDocumentIngestionPipeline(
      { pageTexts, pdfBytes: new Uint8Array([9, 9]), fileName: 'scanned-7p.pdf' },
      { extraction, pageRenderer: renderer },
    );

    expect(result.extractionPath).toBe('vlm_direct');
    expect(extraction.extractFromText).not.toHaveBeenCalled();
    expect(result.pageWindowsCount).toBe(2);
    expect(renderer.renderPagesToImages).toHaveBeenCalledTimes(2);
    expect(extraction.extractFromVisualDocument).toHaveBeenCalledTimes(2);
    expect(result.invoice.lines).toHaveLength(2);
    // Consolidated linesSum = 200.00 + freight 10.00 = 210.00 === grandTotal
    expect(result.mathVerification.mathReconciled).toBe(true);
  });
});
