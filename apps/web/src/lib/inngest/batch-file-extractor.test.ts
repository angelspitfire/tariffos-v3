// @vitest-environment node
import type { ExtractedCommercialInvoice, StructuredExtractionPort } from '@tariffos/agent';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  extractPdfPagesFromBuffer: vi.fn(),
  getActiveLlmRuntimeConfig: vi.fn(),
}));

vi.mock('@tariffos/agent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tariffos/agent')>();
  return {
    ...actual,
    extractPdfPagesFromBuffer: mocks.extractPdfPagesFromBuffer,
  };
});

vi.mock('@/lib/admin/llm-settings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/admin/llm-settings')>();
  return {
    ...actual,
    getActiveLlmRuntimeConfig: mocks.getActiveLlmRuntimeConfig,
  };
});

import {
  BatchFileExtractionError,
  extractBatchItemsFromFile,
} from './batch-file-extractor';

function makeInvoice(overrides?: Partial<ExtractedCommercialInvoice>): ExtractedCommercialInvoice {
  return {
    documentType: 'COMMERCIAL_INVOICE',
    documentReference: 'INV-99',
    currencyCode: 'USD',
    incoterm: 'FOB',
    totals: {
      internationalFreight: '0',
      insuranceAmount: '0',
      discounts: '0',
      invoiceGrandTotal: '1200.00',
    },
    lines: [
      {
        lineNumber: 1,
        pageNumber: 1,
        description: 'Inversor solar híbrido 5kW 48V MPPT',
        quantity: '1',
        unitCode: 'u',
        unitPrice: '1200.00',
        lineTotal: '1200.00',
        originCountryIso2: 'CN',
        needsHumanReview: false,
      },
    ],
    ...overrides,
  };
}

describe('batch-file-extractor (DocumentIngestionPipeline v2 + StructuredExtractionPort)', () => {
  it('keeps clean delimited CSV strictly deterministic without calling extraction port', async () => {
    const extractFromText = vi.fn();
    const structuredExtraction: StructuredExtractionPort = {
      supportsNativePdf: true,
      extractFromText,
      extractFromVisualDocument: vi.fn(),
    };
    const csv = 'SKU,Descripcion,Origen,CIF\nMTR-5,Motor electrico 5HP,CN,500';
    const file = new File([csv], 'lote.csv', { type: 'text/csv' });

    const out = await extractBatchItemsFromFile(file, {
      canUseLlm: true,
      structuredExtraction,
    });

    expect(extractFromText).not.toHaveBeenCalled();
    expect(out.kind).toBe('text');
    expect(out.extractionMethod).toBe('deterministic');
    expect(out.items).toHaveLength(1);
    expect(out.items[0]).toMatchObject({ sku: 'MTR-5', cifValue: 500 });
  });

  it('uses runDocumentIngestionPipeline Stage 2A + prorates header freight/insurance', async () => {
    const densePage = `${'COMMERCIAL INVOICE #INV-99 Seller: Shenzhen Co. '.repeat(4)}1. Hybrid Inverter 5kW 48V MPPT Total $1,200.00`;
    mocks.extractPdfPagesFromBuffer.mockResolvedValueOnce({
      pages: [densePage],
      totalPages: 1,
    });

    const structuredExtraction: StructuredExtractionPort = {
      supportsNativePdf: true,
      extractFromText: vi.fn(async () =>
        makeInvoice({
          totals: {
            internationalFreight: '100.00',
            insuranceAmount: '20.00',
            discounts: '0',
            invoiceGrandTotal: '1320.00',
          },
        }),
      ),
      extractFromVisualDocument: vi.fn(),
    };

    const pdfFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'factura.pdf', {
      type: 'application/pdf',
    });

    const out = await extractBatchItemsFromFile(pdfFile, {
      canUseLlm: true,
      structuredExtraction,
    });

    expect(structuredExtraction.extractFromText).toHaveBeenCalledTimes(1);
    expect(structuredExtraction.extractFromVisualDocument).not.toHaveBeenCalled();
    expect(out.kind).toBe('pdf');
    expect(out.extractionMethod).toBe('llm_vl');
    expect(out.documentMeta).toMatchObject({ documentReference: 'INV-99', incoterm: 'FOB' });
    // 1200 FOB + 100 freight + 20 insurance = 1320 CIF
    expect(out.items[0]?.cifValue).toBe(1320);
  });

  it('falls back to Stage 2B VLM when Text LLM fails math gate and sends native PDF when sparse', async () => {
    mocks.extractPdfPagesFromBuffer.mockResolvedValueOnce({ pages: [], totalPages: 1 });
    const structuredExtraction: StructuredExtractionPort = {
      supportsNativePdf: true,
      extractFromText: vi.fn(),
      extractFromVisualDocument: vi.fn(async () =>
        makeInvoice({
          documentReference: 'SCAN-01',
          totals: {
            internationalFreight: '0',
            insuranceAmount: '0',
            discounts: '0',
            invoiceGrandTotal: '850.00',
          },
          lines: [
            {
              lineNumber: 1,
              pageNumber: 1,
              description: 'Bomba centrífuga acero inoxidable 2HP',
              quantity: '1',
              unitCode: 'u',
              unitPrice: '850.00',
              lineTotal: '850.00',
              originCountryIso2: 'IT',
              needsHumanReview: false,
            },
          ],
        }),
      ),
    };

    const scannedPdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'escaneada.pdf', {
      type: 'application/pdf',
    });

    const out = await extractBatchItemsFromFile(scannedPdf, {
      canUseLlm: true,
      structuredExtraction,
    });

    expect(structuredExtraction.extractFromText).not.toHaveBeenCalled();
    expect(structuredExtraction.extractFromVisualDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: 'escaneada.pdf',
        pageNumbers: [1],
        pdfBytes: expect.any(Uint8Array),
      }),
    );
    expect(out.extractionMethod).toBe('llm_vl');
    expect(out.items[0]?.description).toContain('Bomba centrífuga');
  });

  it('extracts invoice images via StructuredExtractionPort and fails cleanly when VL is unconfigured', async () => {
    const imgFile = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'factura.jpg', {
      type: 'image/jpeg',
    });

    await expect(extractBatchItemsFromFile(imgFile, { canUseLlm: false })).rejects.toBeInstanceOf(
      BatchFileExtractionError,
    );

    const structuredExtraction: StructuredExtractionPort = {
      supportsNativePdf: false,
      extractFromText: vi.fn(),
      extractFromVisualDocument: vi.fn(async () =>
        makeInvoice({
          totals: { internationalFreight: '0', insuranceAmount: '0', discounts: '0', invoiceGrandTotal: '320.00' },
          lines: [
            {
              lineNumber: 1,
              pageNumber: 1,
              description: 'Cable cobre THHN 12 AWG rollo 100m',
              quantity: '1',
              unitCode: 'u',
              unitPrice: '320.00',
              lineTotal: '320.00',
              originCountryIso2: 'US',
              needsHumanReview: false,
            },
          ],
        }),
      ),
    };

    const out = await extractBatchItemsFromFile(imgFile, {
      canUseLlm: true,
      structuredExtraction,
    });

    expect(out.kind).toBe('image');
    expect(out.extractionMethod).toBe('llm_vl');
    expect(structuredExtraction.extractFromVisualDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        renderedPages: [expect.objectContaining({ pageNumber: 1, mimeType: 'image/jpeg' })],
      }),
    );
  });
});
