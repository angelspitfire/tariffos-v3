import { z } from 'zod';
import { BatchFileExtractionError } from './batch-file-extractor.js';
import {
  BATCH_INVOICES_BUCKET,
  MAX_BATCH_STORAGE_BYTES,
  SIGNED_UPLOAD_THRESHOLD_BYTES,
} from './batch-storage-constants.js';
import { createSupabaseAdminClient } from './supabase-admin.js';

export { BATCH_INVOICES_BUCKET, MAX_BATCH_STORAGE_BYTES, SIGNED_UPLOAD_THRESHOLD_BYTES };

const ALLOWED_BATCH_EXTENSIONS = ['.xlsx', '.xls', '.csv', '.txt', '.pdf', '.png', '.jpg', '.jpeg', '.webp'] as const;

const MIME_BY_EXTENSION: Record<string, string> = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export const BatchUploadUrlRequestSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .refine(
      (name) => ALLOWED_BATCH_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext)),
      { message: 'Formato no soportado. Usa XLSX, CSV, TXT, PDF o imagen (PNG/JPG/WEBP).' },
    ),
  contentType: z.string().trim().min(1).max(120).default('application/octet-stream'),
  sizeBytes: z.number().int().positive().max(MAX_BATCH_STORAGE_BYTES),
});

function sanitizeFileName(name: string, fallback = 'invoice.bin'): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.').slice(0, 140) || fallback;
}

function inferMimeFromFileName(fileName: string): string {
  const lower = fileName.toLowerCase();
  const ext = Object.keys(MIME_BY_EXTENSION).find((k) => lower.endsWith(k));
  return ext ? MIME_BY_EXTENSION[ext]! : 'application/octet-stream';
}

export async function createSignedBucketUploadUrl(params: {
  tenantId: string;
  fileName: string;
  bucket: string;
  maxFileBytes: number;
  defaultFileName?: string;
  errorMessage?: string;
  createClient?: () => ReturnType<typeof createSupabaseAdminClient>;
}): Promise<{ storageKey: string; signedUrl: string }> {
  const safeName = sanitizeFileName(params.fileName, params.defaultFileName ?? 'upload.bin');
  const storageKey = `${params.tenantId}/${Date.now()}-${safeName}`;
  const supabase = (params.createClient ?? createSupabaseAdminClient)();

  let { data, error } = await supabase.storage
    .from(params.bucket)
    .createSignedUploadUrl(storageKey);

  if (error && /bucket/i.test(error.message)) {
    await supabase.storage
      .createBucket(params.bucket, {
        public: false,
        fileSizeLimit: params.maxFileBytes,
      })
      .catch(() => undefined);
    ({ data, error } = await supabase.storage
      .from(params.bucket)
      .createSignedUploadUrl(storageKey));
  }

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? params.errorMessage ?? 'No se pudo generar URL de subida.');
  }

  return { storageKey, signedUrl: data.signedUrl };
}

export async function createBatchSignedUploadUrl(
  tenantId: string,
  fileName: string,
  createClient: () => ReturnType<typeof createSupabaseAdminClient> = createSupabaseAdminClient,
): Promise<{ storageKey: string; signedUrl: string }> {
  return createSignedBucketUploadUrl({
    tenantId,
    fileName,
    bucket: BATCH_INVOICES_BUCKET,
    maxFileBytes: MAX_BATCH_STORAGE_BYTES,
    defaultFileName: 'invoice.bin',
    errorMessage: 'No se pudo generar URL de subida para el lote.',
    createClient,
  });
}

export async function downloadBatchFileFromStorage(
  storageKey: string,
  expectedTenantId: string,
  fileNameHint?: string,
  createClient: () => ReturnType<typeof createSupabaseAdminClient> = createSupabaseAdminClient,
): Promise<File> {
  const cleanKey = storageKey.trim();
  if (!cleanKey || cleanKey.includes('..') || !cleanKey.startsWith(`${expectedTenantId}/`)) {
    throw new BatchFileExtractionError('Referencia de archivo inválida o no autorizada.', 403);
  }

  const supabase = createClient();
  const { data, error } = await supabase.storage.from(BATCH_INVOICES_BUCKET).download(cleanKey);
  if (error || !data) {
    throw new BatchFileExtractionError(
      `No se pudo descargar el archivo desde Storage (${error?.message ?? 'vacío'}).`,
      404,
    );
  }

  const fallbackName = cleanKey.split('/').pop() ?? 'invoice.bin';
  const fileName = fileNameHint?.trim() || fallbackName;
  const mime = data.type || inferMimeFromFileName(fileName);
  const bytes = await data.arrayBuffer();
  return new File([bytes], fileName, { type: mime });
}
