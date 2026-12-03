export * from './invoice-extraction.schema.js';
export {
  allocateHeaderChargesByValue,
  assessPdfTextQuality,
  buildPageWindows,
  DEFAULT_VLM_PAGE_WINDOW_SIZE,
  DOCUMENT_TOTAL_TOLERANCE,
  LINE_MATH_TOLERANCE,
  MAX_MOJIBAKE_RATIO,
  MIN_USEFUL_CHARS_PER_PAGE,
  verifyInvoiceMath,
} from './invoice-math-gate.js';
export {
  runDocumentIngestionPipeline,
  type DocumentIngestionInput,
  type DocumentIngestionPorts,
} from './document-ingestion-pipeline.js';
export { shouldUseLlmInvoiceExtraction } from './tabular-heuristic.js';
