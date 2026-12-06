import { isCloudModeEnabled } from '@/lib/runtime-config';

export const PAYMENT_RECEIPTS_BUCKET = 'payment-receipts';
export const MAX_RECEIPT_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_RECEIPT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
] as const;

export function isAllowedReceiptMimeType(type: string): boolean {
  return (ALLOWED_RECEIPT_MIME_TYPES as readonly string[]).includes(type);
}

const RECEIPT_UPLOAD_ERROR =
  'No se pudo subir el comprobante. Intenta adjuntarlo nuevamente o continúa sin comprobante.';

interface UploadUrlResponse {
  directInline?: boolean;
  storageKey?: string;
  signedUrl?: string;
}

export async function uploadPaymentReceipt(
  file: File,
): Promise<{ storageKey: string; uploaded: boolean; error?: string }> {
  if (!isCloudModeEnabled()) {
    return { storageKey: file.name, uploaded: false };
  }

  try {
    const signRes = await fetch('/api/billing/receipts/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      }),
    });
    if (!signRes.ok) {
      return { storageKey: file.name, uploaded: false, error: RECEIPT_UPLOAD_ERROR };
    }

    const signed = (await signRes.json()) as UploadUrlResponse;
    if (signed.directInline) {
      return { storageKey: file.name, uploaded: false };
    }
    if (!signed.signedUrl || !signed.storageKey) {
      return { storageKey: file.name, uploaded: false, error: RECEIPT_UPLOAD_ERROR };
    }

    const putRes = await fetch(signed.signedUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'false',
      },
      body: file,
    });
    if (!putRes.ok) {
      return { storageKey: file.name, uploaded: false, error: RECEIPT_UPLOAD_ERROR };
    }

    return { storageKey: signed.storageKey, uploaded: true };
  } catch {
    return { storageKey: file.name, uploaded: false, error: RECEIPT_UPLOAD_ERROR };
  }
}
