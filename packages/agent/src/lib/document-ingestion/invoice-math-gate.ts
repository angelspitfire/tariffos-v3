import { Decimal } from 'decimal.js';
import { EngineDecimal, toNonNegativeDecimal, type EngineDecimalValue } from '../pipeline/duty-valuation.js';
import type {
  AllocatedLineCharges,
  ExtractedCommercialInvoice,
  InvoiceMathIssue,
  InvoiceMathVerificationResult,
  PdfTextQualityAssessment,
} from './invoice-extraction.schema.js';

export const MIN_USEFUL_CHARS_PER_PAGE = 120;
export const MAX_MOJIBAKE_RATIO = 0.02;
export const LINE_MATH_TOLERANCE = new EngineDecimal('0.05');
export const DOCUMENT_TOTAL_TOLERANCE = new EngineDecimal('0.10');
export const DEFAULT_VLM_PAGE_WINDOW_SIZE = 5;

const ZERO = new EngineDecimal(0);

function round2(val: EngineDecimalValue): EngineDecimalValue {
  return val.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Stage 1 heuristic (< 80 ms, $0): inspects per-page `unpdf` text density and
 * mojibake (`\uFFFD`) ratio to detect scanned PDFs or broken font encodings.
 */
export function assessPdfTextQuality(pageTexts: readonly string[]): PdfTextQualityAssessment {
  const totalPages = pageTexts.length;
  if (totalPages === 0) {
    return { requiresVlm: true, totalPages: 0, sparsePages: [], mojibakePages: [], reason: 'No text pages extracted from document' };
  }

  const sparsePages: number[] = [];
  const mojibakePages: number[] = [];

  pageTexts.forEach((raw, idx) => {
    const pageNum = idx + 1;
    const usefulChars = raw.replace(/\s+/g, '').length;
    if (usefulChars < MIN_USEFUL_CHARS_PER_PAGE) {
      sparsePages.push(pageNum);
    }
    const mojibakeCount = (raw.match(/\uFFFD/g) ?? []).length;
    if (usefulChars > 0 && mojibakeCount / usefulChars > MAX_MOJIBAKE_RATIO) {
      mojibakePages.push(pageNum);
    }
  });

  const requiresVlm = sparsePages.length > 0 || mojibakePages.length > 0;
  return {
    requiresVlm, totalPages, sparsePages, mojibakePages,
    ...(requiresVlm
      ? { reason: sparsePages.length > 0 ? `Sparse text (<${MIN_USEFUL_CHARS_PER_PAGE} chars) on page(s): ${sparsePages.join(', ')}` : `Corrupted font / mojibake detected on page(s): ${mojibakePages.join(', ')}` }
      : {}),
  };
}

/**
 * Stage 3 deterministic arithmetic reconciliation using `decimal.js`:
 * - Per-line: |quantity * unitPrice - lineTotal| <= 0.05
 * - Document: |sum(lines) + freight + insurance - discounts - grandTotal| <= 0.10
 *   (or |sum(lines) - discounts - grandTotal| <= 0.10 when grandTotal is merchandise-only)
 */
export function verifyInvoiceMath(
  invoice: ExtractedCommercialInvoice,
): InvoiceMathVerificationResult {
  const issues: InvoiceMathIssue[] = [];
  let linesSum = ZERO;

  for (const line of invoice.lines) {
    const qty = toNonNegativeDecimal(line.quantity);
    const unitPrice = toNonNegativeDecimal(line.unitPrice);
    const lineTotal = toNonNegativeDecimal(line.lineTotal);
    const expectedLine = round2(qty.times(unitPrice));
    linesSum = linesSum.plus(lineTotal);

    if (expectedLine.minus(lineTotal).abs().greaterThan(LINE_MATH_TOLERANCE)) {
      issues.push({
        scope: 'LINE',
        lineNumber: line.lineNumber,
        pageNumber: line.pageNumber,
        code: 'LINE_MATH_MISMATCH',
        expected: expectedLine.toFixed(2),
        actual: lineTotal.toFixed(2),
        message: `Line ${line.lineNumber} (p.${line.pageNumber}): ${line.quantity} x ${line.unitPrice} = ${expectedLine.toFixed(2)} != ${lineTotal.toFixed(2)}`,
      });
    }

    if (line.needsHumanReview) {
      issues.push({
        scope: 'LINE',
        lineNumber: line.lineNumber,
        pageNumber: line.pageNumber,
        code: 'LINE_NEEDS_HUMAN_REVIEW',
        message: line.reviewReason ?? `Line ${line.lineNumber} (p.${line.pageNumber}) flagged for human review`,
      });
    }
  }

  const freight = toNonNegativeDecimal(invoice.totals.internationalFreight);
  const insurance = toNonNegativeDecimal(invoice.totals.insuranceAmount);
  const discounts = toNonNegativeDecimal(invoice.totals.discounts);
  const declaredGrand = toNonNegativeDecimal(invoice.totals.invoiceGrandTotal);

  const expectedWithCharges = round2(linesSum.plus(freight).plus(insurance).minus(discounts));
  const expectedMerchOnly = round2(linesSum.minus(discounts));

  const matchesWithCharges = expectedWithCharges.minus(declaredGrand).abs().lessThanOrEqualTo(DOCUMENT_TOTAL_TOLERANCE);
  const matchesMerchOnly = expectedMerchOnly.minus(declaredGrand).abs().lessThanOrEqualTo(DOCUMENT_TOTAL_TOLERANCE);

  if (!matchesWithCharges && !matchesMerchOnly) {
    issues.push({
      scope: 'DOCUMENT',
      code: 'DOCUMENT_TOTAL_MISMATCH',
      expected: expectedWithCharges.toFixed(2),
      actual: declaredGrand.toFixed(2),
      message: `Document total mismatch: expected ${expectedWithCharges.toFixed(2)} (or ${expectedMerchOnly.toFixed(2)} merch-only), got ${declaredGrand.toFixed(2)}`,
    });
  }

  const mathIssues = issues.filter((i) => i.code !== 'LINE_NEEDS_HUMAN_REVIEW');
  return {
    mathReconciled: mathIssues.length === 0,
    requiresHitlReview: issues.length > 0,
    linesSum: round2(linesSum).toFixed(2),
    expectedGrandTotalWithCharges: expectedWithCharges.toFixed(2),
    declaredGrandTotal: round2(declaredGrand).toFixed(2),
    issues,
  };
}

function prorateTotalByValue(
  values: EngineDecimalValue[],
  totalToAllocate: EngineDecimalValue,
  highestIdx: number,
): string[] {
  const sum = values.reduce((acc, v) => acc.plus(v), ZERO);
  if (totalToAllocate.lessThanOrEqualTo(ZERO) || sum.lessThanOrEqualTo(ZERO)) {
    return values.map(() => '0.00');
  }
  const rounded = values.map((v) => round2(totalToAllocate.times(v).dividedBy(sum)));
  const allocatedSum = rounded.reduce((acc, v) => acc.plus(v), ZERO);
  const residual = round2(totalToAllocate.minus(allocatedSum));
  if (!residual.isZero() && rounded[highestIdx]) {
    rounded[highestIdx] = round2(rounded[highestIdx]!.plus(residual));
  }
  return rounded.map((v) => v.toFixed(2));
}

/**
 * Deterministically prorates header freight & insurance across lines by value
 * using `decimal.js`, applying any residual cent onto the highest-value line.
 */
export function allocateHeaderChargesByValue(
  lines: ReadonlyArray<{ lineNumber: number; lineTotal: string }>,
  totalFreight: string,
  totalInsurance: string,
): AllocatedLineCharges[] {
  if (lines.length === 0) return [];
  const values = lines.map((l) => toNonNegativeDecimal(l.lineTotal));
  let highestIdx = 0;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i]!.greaterThan(values[highestIdx]!)) highestIdx = i;
  }

  const freightShares = prorateTotalByValue(values, toNonNegativeDecimal(totalFreight), highestIdx);
  const insuranceShares = prorateTotalByValue(values, toNonNegativeDecimal(totalInsurance), highestIdx);

  return lines.map((line, i) => ({
    lineNumber: line.lineNumber,
    allocatedFreight: freightShares[i] ?? '0.00',
    allocatedInsurance: insuranceShares[i] ?? '0.00',
  }));
}

/** Partitions a multipage PDF into fixed-size windows (default 5 pages) for Inngest `step.run`. */
export function buildPageWindows(
  totalPages: number,
  windowSize = DEFAULT_VLM_PAGE_WINDOW_SIZE,
): number[][] {
  const safePages = Math.max(0, Math.floor(totalPages));
  const safeWindow = Math.max(1, Math.floor(windowSize));
  const windows: number[][] = [];
  for (let start = 1; start <= safePages; start += safeWindow) {
    const end = Math.min(safePages, start + safeWindow - 1);
    const windowPages: number[] = [];
    for (let p = start; p <= end; p += 1) windowPages.push(p);
    windows.push(windowPages);
  }
  return windows;
}
