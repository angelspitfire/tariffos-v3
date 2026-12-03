import type { LlmProviderPort } from '@tariffos/ai-client';
import { describe, expect, it, vi } from 'vitest';
import type { ExtractedCommercialInvoice } from '../lib/document-ingestion/invoice-extraction.schema.js';
import {
  createAiStructuredExtractionAdapter,
  InMemoryStructuredExtractionAdapter,
} from './ai-structured-extraction.js';

function sampleInvoice(): ExtractedCommercialInvoice {
  return {
    documentType: 'COMMERCIAL_INVOICE',
    documentReference: 'INV-2026-01',
    currencyCode: 'USD',
    incoterm: 'FOB',
    totals: {
      internationalFreight: '100',
      insuranceAmount: '20',
      discounts: '0',
      invoiceGrandTotal: '1120',
    },
    lines: [
      {
        lineNumber: 1,
        pageNumber: 1,
        description: 'Bomba centrífuga acero inoxidable 2HP',
        quantity: '2',
        unitCode: 'u',
        unitPrice: '500',
        lineTotal: '1000',
        originCountryIso2: 'IT',
        needsHumanReview: false,
      },
    ],
  };
}

describe('StructuredExtractionPort adapters', () => {
  it('supports InMemoryStructuredExtractionAdapter for deterministic ingestion tests', async () => {
    const invoice = sampleInvoice();
    const adapter = new InMemoryStructuredExtractionAdapter({ textInvoice: invoice, visualInvoice: invoice });

    expect(adapter.supportsNativePdf).toBe(true);
    await expect(adapter.extractFromText({ text: 'INV-2026-01' })).resolves.toEqual(invoice);
    await expect(
      adapter.extractFromVisualDocument({ pageNumbers: [1], pdfBytes: new Uint8Array([0x25, 0x50]) }),
    ).resolves.toEqual(invoice);
  });

  it('routes extractFromText and extractFromVisualDocument through LlmProviderPort', async () => {
    const invoice = sampleInvoice();
    const generateJson = vi.fn().mockResolvedValue(invoice);
    const provider: LlmProviderPort = {
      generateText: vi.fn(),
      generateJson,
      embed: vi.fn(),
    } as unknown as LlmProviderPort;

    const adapter = createAiStructuredExtractionAdapter({ provider, supportsNativePdf: true });
    const textResult = await adapter.extractFromText({ text: 'COMMERCIAL INVOICE', fileName: 'f.pdf' });
    expect(textResult.documentReference).toBe('INV-2026-01');
    expect(generateJson).toHaveBeenCalledTimes(1);

    const visualResult = await adapter.extractFromVisualDocument({
      fileName: 'f.pdf',
      pageNumbers: [1, 2],
      pdfBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    });
    expect(visualResult.lines).toHaveLength(1);
    expect(generateJson.mock.calls[1]?.[2]?.attachments).toEqual([
      expect.objectContaining({ type: 'inline', mimeType: 'application/pdf' }),
    ]);
  });
});
