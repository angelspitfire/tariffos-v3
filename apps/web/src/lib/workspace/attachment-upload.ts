import { SIGNED_UPLOAD_THRESHOLD_BYTES } from '@tariffos/shared-types';
import { trySignedBatchUpload } from './signed-batch-upload';
import type { WorkspaceAttachment } from './types';

const MAX_INLINE_TEXT_CHARS = 48_000;
const MAX_INLINE_CHAT_ROWS = 25;
const MIN_PDF_TEXT_LAYER_CHARS = 40;
const MULTI_PAGE_PDF_THRESHOLD = 5;
const LONG_PDF_TEXT_THRESHOLD = 16_000;
const MAX_INLINE_EXTRACT_BYTES = 10 * 1024 * 1024;
const DEFAULT_EXTRACT_TIMEOUT_MS = 30_000;
const PREVIEW_LINES_LIMIT = 12;

export interface ExtractAttachmentOptions {
  timeoutMs?: number;
}

function buildCompactPreview(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .slice(0, PREVIEW_LINES_LIMIT)
    .join('\n');
}

async function safeSignedUpload(file: File, timeoutMs: number): Promise<string | undefined> {
  if (typeof fetch === 'undefined') return undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const uploaded = await trySignedBatchUpload(file, controller.signal);
    return uploaded?.storageKey;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

async function extractSingleAttachment(
  file: File,
  timeoutMs: number,
): Promise<WorkspaceAttachment> {
  let extractedText: string | undefined;
  let imageDataUrl: string | undefined;
  let storageKey: string | undefined;
  let estimatedRows: number | undefined;
  let scannedPdf: boolean | undefined;
  let warningMessage: string | undefined;

  const isLegacyXls = /\.xls$/i.test(file.name);
  const isJson = file.type === 'application/json' || /\.json$/i.test(file.name);
  const isText = isJson || /text|csv/i.test(file.type) || /\.(txt|csv)$/i.test(file.name);
  const isExtractableBinary =
    /pdf|spreadsheetml|image\/(png|jpeg|webp)/i.test(file.type) ||
    /\.(pdf|xlsx|png|jpe?g|webp)$/i.test(file.name);

  if (isLegacyXls) {
    warningMessage = 'Formato .xls antiguo: guárdalo como .xlsx o .csv para extraer las filas.';
  }

  if (file.size > SIGNED_UPLOAD_THRESHOLD_BYTES && (isText || isExtractableBinary)) {
    storageKey = await safeSignedUpload(file, timeoutMs);
  }

  if (!storageKey && isText && file.size <= MAX_INLINE_EXTRACT_BYTES) {
    try {
      const fullText = await file.text();
      const nonEmptyLines = fullText.split(/\r?\n/).filter((l) => l.trim().length > 0);
      const dataRows = Math.max(0, nonEmptyLines.length - 1);
      if (!isJson && (dataRows > MAX_INLINE_CHAT_ROWS || fullText.length > MAX_INLINE_TEXT_CHARS)) {
        estimatedRows = dataRows;
        storageKey = await safeSignedUpload(file, timeoutMs);
        extractedText = storageKey
          ? buildCompactPreview(fullText)
          : fullText.slice(0, MAX_INLINE_TEXT_CHARS);
      } else {
        extractedText = fullText.slice(0, MAX_INLINE_TEXT_CHARS);
      }
    } catch {
      extractedText = undefined;
    }
  } else if (
    !storageKey &&
    isExtractableBinary &&
    file.size <= MAX_INLINE_EXTRACT_BYTES &&
    typeof fetch !== 'undefined'
  ) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/attachments/extract', {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      if (res.ok) {
        const payload = (await res.json()) as {
          kind?: string;
          text?: string;
          dataUrl?: string;
          rowCount?: number;
          pagesExtracted?: number;
        };
        const rawText = payload.text ?? '';
        if (payload.kind === 'xlsx' && (payload.rowCount ?? 0) > MAX_INLINE_CHAT_ROWS + 1) {
          estimatedRows = Math.max(1, (payload.rowCount ?? 1) - 1);
          storageKey = await safeSignedUpload(file, timeoutMs);
          extractedText = storageKey ? buildCompactPreview(rawText) : rawText;
        } else if (payload.kind === 'pdf' && rawText.trim().length < MIN_PDF_TEXT_LAYER_CHARS) {
          scannedPdf = true;
          storageKey = await safeSignedUpload(file, timeoutMs);
        } else if (
          payload.kind === 'pdf' &&
          ((payload.pagesExtracted ?? 0) > MULTI_PAGE_PDF_THRESHOLD ||
            rawText.length > LONG_PDF_TEXT_THRESHOLD)
        ) {
          storageKey = await safeSignedUpload(file, timeoutMs);
          extractedText = storageKey ? buildCompactPreview(rawText) : rawText;
        } else {
          if (rawText) extractedText = rawText;
          if (payload.dataUrl) imageDataUrl = payload.dataUrl;
        }
      }
    } catch {
      // Graceful fallback to filename attachment when extraction aborts or fails
    } finally {
      clearTimeout(timer);
    }
  }

  if (!isLegacyXls && isExtractableBinary && !extractedText && !imageDataUrl && !storageKey) {
    warningMessage = 'Sin texto extraído automáticamente; añade una breve descripción al enviar.';
  }

  return {
    id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    ...(extractedText ? { extractedText } : {}),
    ...(imageDataUrl ? { imageDataUrl } : {}),
    ...(storageKey ? { storageKey } : {}),
    ...(typeof estimatedRows === 'number' ? { estimatedRows } : {}),
    ...(scannedPdf ? { scannedPdf } : {}),
    ...(warningMessage ? { warningMessage } : {}),
  };
}

/**
 * Extracts text/previews for small chat files or routes heavy (>25 rows / >3.5 MB) and scanned/multi-page PDF
 * attachments directly to tenant-scoped Storage (`storageKey`) for durable Inngest batch execution.
 */
export async function extractWorkspaceAttachments(
  files: FileList | readonly File[],
  options: ExtractAttachmentOptions = {},
): Promise<WorkspaceAttachment[]> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_EXTRACT_TIMEOUT_MS;
  const fileList = Array.from(files);
  if (fileList.length === 0) return [];
  return Promise.all(fileList.map((file) => extractSingleAttachment(file, timeoutMs)));
}

export function createExtractingPlaceholders(files: readonly File[]): WorkspaceAttachment[] {
  const baseTime = Date.now();
  return files.map((file, idx) => ({
    id: `att-${baseTime}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    status: 'extracting',
  }));
}

export function mergeExtractedAttachmentPlaceholders(
  prev: readonly WorkspaceAttachment[],
  placeholders: readonly WorkspaceAttachment[],
  extracted: readonly WorkspaceAttachment[],
): WorkspaceAttachment[] {
  const placeholderIds = new Set(placeholders.map((p) => p.id));
  const stillPending = new Set(prev.map((item) => item.id));
  const completed = extracted.map((item, idx) => ({
    ...item,
    id: placeholders[idx]?.id ?? item.id,
    status: 'ready' as const,
  }));
  const retained = prev.filter((item) => !placeholderIds.has(item.id));
  return [...retained, ...completed.filter((item) => stillPending.has(item.id))];
}
