import {
  allocateHeaderChargesByValue,
  canRunLiveLlmForProvider,
  createAiStructuredExtractionAdapter,
  extractPdfPagesFromBuffer,
  runDocumentIngestionPipeline,
  shouldUseLlmInvoiceExtraction,
  type InvoiceItemInput,
  type RgiLlmRuntimeOverride,
  type StructuredExtractionPort,
} from '@tariffos/agent';
import { getActiveLlmRuntimeConfig, toRgiLlmRuntimeOverride } from '../llm-runtime-config.js';
import { mapExtractedInvoiceToBatchItems, mapIngestionResultToBatch } from './batch-ingestion-mapper.js';
import { parseBatchTextToItems } from './batch-text-parser.js';
import { formatRowsToDelimitedText, parseXlsxBufferToRows } from './xlsx-parser.js';

export const MAX_BATCH_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_BATCH_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_IMAGE_UPLOAD_BYTES = MAX_BATCH_IMAGE_BYTES;
export const MAX_BATCH_PDF_PAGES = 15;
const MIN_PDF_TEXT_LAYER_CHARS = 40;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const IMAGE_MIME_BY_EXT: Record<string, 'image/png' | 'image/jpeg' | 'image/webp'> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export class BatchFileExtractionError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface BatchDocumentMetadata {
  documentReference?: string;
  shipper?: string;
  consignee?: string;
  incoterm?: string;
}

export interface ExtractedBatchFileResult {
  items: InvoiceItemInput[];
  fileName: string;
  kind: 'xlsx' | 'pdf' | 'image' | 'text';
  extractionMethod: 'deterministic' | 'llm_vl';
  documentMeta?: BatchDocumentMetadata;
}

export interface ExtractBatchFileOptions {
  structuredExtraction?: StructuredExtractionPort;
  runWindowStep?: <T>(stepId: string, fn: () => Promise<T>) => Promise<T>;
  canUseLlm?: boolean;
  maxUploadBytes?: number;
  getActiveLlmConfig?: typeof getActiveLlmRuntimeConfig;
  extractPdfPages?: typeof extractPdfPagesFromBuffer;
}

async function resolveExtractorContext(options: ExtractBatchFileOptions): Promise<{
  canUseLlm: boolean;
  runtimeLlm?: RgiLlmRuntimeOverride;
}> {
  if (options.canUseLlm !== undefined) return { canUseLlm: options.canUseLlm };
  const loadConfig = options.getActiveLlmConfig ?? getActiveLlmRuntimeConfig;
  const active = await loadConfig();
  return { canUseLlm: canRunLiveLlmForProvider(active.provider), runtimeLlm: toRgiLlmRuntimeOverride(active) };
}

function resolveImageMime(file: File): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  const mime = file.type.toLowerCase();
  if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/webp') return mime;
  if (mime === 'image/jpg') return 'image/jpeg';
  const ext = Object.keys(IMAGE_MIME_BY_EXT).find((k) => file.name.toLowerCase().endsWith(k));
  return ext ? IMAGE_MIME_BY_EXT[ext]! : null;
}

async function extractPdfBatch(
  file: File,
  extraction: StructuredExtractionPort | null,
  options: ExtractBatchFileOptions,
  extractPdfPages: typeof extractPdfPagesFromBuffer,
): Promise<ExtractedBatchFileResult> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const { pages } = await extractPdfPages(new Uint8Array(buffer), { maxPages: MAX_BATCH_PDF_PAGES });
  const joinedText = pages.join('\n');
  const needsLlm = shouldUseLlmInvoiceExtraction(joinedText);

  if (needsLlm && extraction) {
    try {
      const ingestion = await runDocumentIngestionPipeline(
        { pageTexts: pages, pdfBytes: new Uint8Array(buffer), fileName: file.name },
        { extraction, runWindowStep: options.runWindowStep },
      );
      const mapped = mapIngestionResultToBatch(ingestion);
      if (mapped.items.length > 0) {
        return {
          items: mapped.items,
          fileName: file.name,
          kind: 'pdf',
          extractionMethod: 'llm_vl',
          documentMeta: mapped.documentMeta,
        };
      }
    } catch {
      if (joinedText.trim().length < MIN_PDF_TEXT_LAYER_CHARS) {
        throw new BatchFileExtractionError('No se pudo extraer texto del PDF escaneado mediante el modelo VL.', 422);
      }
    }
  }

  if (joinedText.trim().length < MIN_PDF_TEXT_LAYER_CHARS && !extraction) {
    throw new BatchFileExtractionError(
      'Este PDF parece escaneado sin texto seleccionable; configura un modelo VL para procesarlo.',
      422,
    );
  }

  return { items: parseBatchTextToItems(joinedText), fileName: file.name, kind: 'pdf', extractionMethod: 'deterministic' };
}

/**
 * Extracts normalized batch items from `.xlsx`, `.csv`, `.txt`, `.pdf` (via
 * `runDocumentIngestionPipeline` + `StructuredExtractionPort`), and invoice images.
 */
export async function extractBatchItemsFromFile(
  file: File,
  options: ExtractBatchFileOptions = {},
): Promise<ExtractedBatchFileResult> {
  const maxBytes = options.maxUploadBytes ?? MAX_BATCH_UPLOAD_BYTES;
  if (file.size > maxBytes) {
    throw new BatchFileExtractionError('El archivo supera el límite permitido.', 413);
  }

  const mime = file.type.toLowerCase();
  const nameLower = file.name.toLowerCase();

  if (mime === XLSX_MIME || nameLower.endsWith('.xlsx')) {
    const rows = parseXlsxBufferToRows(new Uint8Array(await file.arrayBuffer()));
    return { items: parseBatchTextToItems(formatRowsToDelimitedText(rows)), fileName: file.name, kind: 'xlsx', extractionMethod: 'deterministic' };
  }
  if (mime.startsWith('text/') || mime === 'application/csv' || /\.(csv|txt)$/i.test(nameLower)) {
    return { items: parseBatchTextToItems(await file.text()), fileName: file.name, kind: 'text', extractionMethod: 'deterministic' };
  }

  const ctx = await resolveExtractorContext(options);
  const extraction = ctx.canUseLlm
    ? (options.structuredExtraction ?? createAiStructuredExtractionAdapter({ runtimeLlm: ctx.runtimeLlm }))
    : null;

  if (mime === 'application/pdf' || nameLower.endsWith('.pdf')) {
    return extractPdfBatch(file, extraction, options, options.extractPdfPages ?? extractPdfPagesFromBuffer);
  }

  const imageMime = resolveImageMime(file);
  if (imageMime) {
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      throw new BatchFileExtractionError('La imagen de factura supera el límite de 6 MB.', 413);
    }
    if (!extraction) {
      throw new BatchFileExtractionError('Se requiere un modelo VL configurado para extraer facturas desde imagen.', 422);
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const invoice = await extraction.extractFromVisualDocument({
      fileName: file.name,
      pageNumbers: [1],
      renderedPages: [{ pageNumber: 1, mimeType: imageMime, base64Data: buffer.toString('base64') }],
    });
    const allocated = allocateHeaderChargesByValue(
      invoice.lines,
      invoice.totals.internationalFreight,
      invoice.totals.insuranceAmount,
    );
    const mapped = mapExtractedInvoiceToBatchItems(invoice, allocated);
    return {
      items: mapped.items,
      fileName: file.name,
      kind: 'image',
      extractionMethod: 'llm_vl',
      documentMeta: mapped.documentMeta,
    };
  }

  throw new BatchFileExtractionError(
    `Formato no soportado (${file.name}). Usa .xlsx, .csv, .txt, .pdf o imagen (.png/.jpg/.webp).`,
    415,
  );
}
