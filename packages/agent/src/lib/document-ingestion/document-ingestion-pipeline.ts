import type {
  PdfPageRendererPort,
  StructuredExtractionPort,
} from '../../domain/ports/structured-extraction.port.js';
import {
  ExtractedCommercialInvoiceSchema,
  type DocumentIngestionResult,
  type ExtractedCommercialInvoice,
} from './invoice-extraction.schema.js';
import {
  allocateHeaderChargesByValue,
  assessPdfTextQuality,
  buildPageWindows,
  DEFAULT_VLM_PAGE_WINDOW_SIZE,
  verifyInvoiceMath,
} from './invoice-math-gate.js';

export interface DocumentIngestionInput {
  pageTexts: readonly string[];
  pdfBytes?: Uint8Array;
  fileName?: string;
  pageWindowSize?: number;
}

export interface DocumentIngestionPorts {
  extraction: StructuredExtractionPort;
  pageRenderer?: PdfPageRendererPort;
  /** Optional Inngest `step.run` wrapper so each 5-page VLM window is durable. */
  runWindowStep?: <T>(stepId: string, fn: () => Promise<T>) => Promise<T>;
}

function mergeWindowInvoices(
  windows: ExtractedCommercialInvoice[],
): ExtractedCommercialInvoice {
  if (windows.length === 0) {
    throw new Error('[DocumentIngestion] No invoice windows extracted.');
  }
  const first = windows[0]!;
  const last = windows[windows.length - 1]!;
  let seq = 0;
  const mergedLines = windows.flatMap((w) =>
    w.lines.map((line) => {
      seq += 1;
      return { ...line, lineNumber: seq };
    }),
  );

  return ExtractedCommercialInvoiceSchema.parse({
    ...first,
    totals: last.totals,
    lines: mergedLines,
  });
}

async function runVisualWindows(
  input: DocumentIngestionInput,
  ports: DocumentIngestionPorts,
  totalPages: number,
): Promise<{ invoice: ExtractedCommercialInvoice; windowsCount: number }> {
  const pageCount = Math.max(1, totalPages);
  const windows = buildPageWindows(
    pageCount,
    input.pageWindowSize ?? DEFAULT_VLM_PAGE_WINDOW_SIZE,
  );
  const windowResults: ExtractedCommercialInvoice[] = [];

  for (let idx = 0; idx < windows.length; idx += 1) {
    const pageNumbers = windows[idx]!;
    const execute = async () => {
      const renderedPages =
        !ports.extraction.supportsNativePdf && input.pdfBytes && ports.pageRenderer
          ? await ports.pageRenderer.renderPagesToImages(input.pdfBytes, pageNumbers)
          : undefined;
      const raw = await ports.extraction.extractFromVisualDocument({
        fileName: input.fileName,
        pageNumbers,
        pdfBytes: ports.extraction.supportsNativePdf ? input.pdfBytes : undefined,
        renderedPages,
      });
      return ExtractedCommercialInvoiceSchema.parse(raw);
    };

    const parsed = ports.runWindowStep
      ? await ports.runWindowStep(`vlm-window-${idx + 1}`, execute)
      : await execute();
    windowResults.push(parsed);
  }

  return {
    invoice: mergeWindowInvoices(windowResults),
    windowsCount: windows.length,
  };
}

/**
 * Hybrid document ingestion pipeline:
 * Stage 1 (`unpdf` text heuristic) -> Stage 2A (fast Text LLM) -> Stage 3 (`decimal.js` math gate)
 * -> Stage 2B (5-page window VLM fallback) -> deterministic charge proration + HITL gate.
 */
export async function runDocumentIngestionPipeline(
  input: DocumentIngestionInput,
  ports: DocumentIngestionPorts,
): Promise<DocumentIngestionResult> {
  const quality = assessPdfTextQuality(input.pageTexts);

  if (!quality.requiresVlm) {
    const rawTextInvoice = await ports.extraction.extractFromText({
      text: input.pageTexts.join('\n\n'),
      fileName: input.fileName,
    });
    const textInvoice = ExtractedCommercialInvoiceSchema.parse(rawTextInvoice);
    const textMath = verifyInvoiceMath(textInvoice);

    if (textMath.mathReconciled && !textMath.requiresHitlReview) {
      const allocatedCharges = allocateHeaderChargesByValue(
        textInvoice.lines,
        textInvoice.totals.internationalFreight,
        textInvoice.totals.insuranceAmount,
      );
      return {
        invoice: textInvoice,
        extractionPath: 'text_llm',
        pagesProcessed: quality.totalPages,
        pageWindowsCount: 1,
        mathVerification: textMath,
        allocatedCharges,
        requiresHitlReview: false,
      };
    }
  }

  const { invoice: vlmInvoice, windowsCount } = await runVisualWindows(
    input,
    ports,
    quality.totalPages,
  );
  const vlmMath = verifyInvoiceMath(vlmInvoice);
  const allocatedCharges = allocateHeaderChargesByValue(
    vlmInvoice.lines,
    vlmInvoice.totals.internationalFreight,
    vlmInvoice.totals.insuranceAmount,
  );

  return {
    invoice: vlmInvoice,
    extractionPath: quality.requiresVlm ? 'vlm_direct' : 'vlm_fallback',
    pagesProcessed: Math.max(1, quality.totalPages),
    pageWindowsCount: windowsCount,
    mathVerification: vlmMath,
    allocatedCharges,
    requiresHitlReview: vlmMath.requiresHitlReview,
  };
}
