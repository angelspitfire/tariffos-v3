import { describe, expect, it } from 'vitest';
import type { ExtractedCommercialInvoice } from './invoice-extraction.schema.js';
import {
  allocateHeaderChargesByValue,
  assessPdfTextQuality,
  buildPageWindows,
  verifyInvoiceMath,
} from './invoice-math-gate.js';

function sampleInvoice(overrides?: Partial<ExtractedCommercialInvoice>): ExtractedCommercialInvoice {
  return {
    documentType: 'COMMERCIAL_INVOICE',
    documentReference: 'INV-2026-001',
    currencyCode: 'USD',
    incoterm: 'FOB',
    totals: {
      merchandiseSubtotal: '300.00',
      internationalFreight: '100.00',
      insuranceAmount: '10.00',
      discounts: '0',
      invoiceGrandTotal: '410.00',
    },
    lines: [
      {
        lineNumber: 1,
        pageNumber: 1,
        description: 'Industrial centrifugal pump 2HP',
        quantity: '2',
        unitCode: 'u',
        unitPrice: '50.00',
        lineTotal: '100.00',
        needsHumanReview: false,
      },
      {
        lineNumber: 2,
        pageNumber: 1,
        description: 'Three-phase electric motor 5kW',
        quantity: '4',
        unitCode: 'u',
        unitPrice: '50.00',
        lineTotal: '200.00',
        needsHumanReview: false,
      },
    ],
    ...overrides,
  };
}

describe('invoice-math-gate', () => {
  it('flags sparse pages (<120 chars) and mojibake pages for direct VLM routing', () => {
    const clean = assessPdfTextQuality(['A'.repeat(150), 'B'.repeat(200)]);
    expect(clean.requiresVlm).toBe(false);
    expect(clean.sparsePages).toEqual([]);

    const sparse = assessPdfTextQuality(['A'.repeat(180), 'Scanned page 2']);
    expect(sparse.requiresVlm).toBe(true);
    expect(sparse.sparsePages).toEqual([2]);

    const corrupted = assessPdfTextQuality([`${'X'.repeat(140)}${'\uFFFD'.repeat(10)}`]);
    expect(corrupted.requiresVlm).toBe(true);
    expect(corrupted.mojibakePages).toEqual([1]);
  });

  it('reconciles valid invoice lines and document grand total (both with charges and merchandise-only)', () => {
    const withCharges = verifyInvoiceMath(sampleInvoice());
    expect(withCharges.mathReconciled).toBe(true);
    expect(withCharges.requiresHitlReview).toBe(false);
    expect(withCharges.issues).toEqual([]);

    const merchOnly = verifyInvoiceMath(
      sampleInvoice({
        totals: {
          internationalFreight: '100.00',
          insuranceAmount: '10.00',
          discounts: '0',
          invoiceGrandTotal: '300.00',
        },
      }),
    );
    expect(merchOnly.mathReconciled).toBe(true);
  });

  it('detects line arithmetic mismatch, document total mismatch, and needsHumanReview flags', () => {
    const inv = sampleInvoice({
      lines: [
        {
          lineNumber: 1,
          pageNumber: 2,
          description: 'Corrupted OCR line',
          quantity: '3',
          unitCode: 'u',
          unitPrice: '50.00',
          lineTotal: '180.00', // should be 150.00
          needsHumanReview: true,
          reviewReason: 'Blurry stamp over quantity',
        },
      ],
      totals: {
        internationalFreight: '0',
        insuranceAmount: '0',
        discounts: '0',
        invoiceGrandTotal: '250.00',
      },
    });

    const res = verifyInvoiceMath(inv);
    expect(res.mathReconciled).toBe(false);
    expect(res.requiresHitlReview).toBe(true);
    expect(res.issues.some((i) => i.code === 'LINE_MATH_MISMATCH' && i.pageNumber === 2)).toBe(true);
    expect(res.issues.some((i) => i.code === 'DOCUMENT_TOTAL_MISMATCH')).toBe(true);
    expect(res.issues.some((i) => i.code === 'LINE_NEEDS_HUMAN_REVIEW' && i.lineNumber === 1)).toBe(true);
  });

  it('prorates freight and insurance with decimal.js and adjusts residual penny on highest-value line', () => {
    const lines = [
      { lineNumber: 1, lineTotal: '100.00' },
      { lineNumber: 2, lineTotal: '100.00' },
      { lineNumber: 3, lineTotal: '100.01' }, // highest-value line receives residual penny
    ];
    const allocated = allocateHeaderChargesByValue(lines, '10.00', '1.00');
    // 10.00 / 3 = 3.3333... -> 3.33, 3.33, 3.34 (sum === 10.00 exact!)
    const freightSum = allocated.reduce((acc, a) => acc + Math.round(Number(a.allocatedFreight) * 100), 0);
    const insSum = allocated.reduce((acc, a) => acc + Math.round(Number(a.allocatedInsurance) * 100), 0);
    expect(freightSum).toBe(1000);
    expect(insSum).toBe(100);
    expect(allocated[2]?.allocatedFreight).toBe('3.34');
  });

  it('splits multipage PDFs into 5-page windows', () => {
    expect(buildPageWindows(1)).toEqual([[1]]);
    expect(buildPageWindows(5)).toEqual([[1, 2, 3, 4, 5]]);
    expect(buildPageWindows(12)).toEqual([
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
      [11, 12],
    ]);
  });
});
