import { createSignedBucketUploadUrl, createSupabaseAdminClient } from '@tariffos/runtime';
import { z } from 'zod';
import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  MAX_RECEIPT_SIZE_BYTES,
  PAYMENT_RECEIPTS_BUCKET,
} from '@/lib/funnel/receipt-upload';
import { isCloudModeEnabled } from '@/lib/runtime-config';

const ReceiptUploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  contentType: z.enum(ALLOWED_RECEIPT_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_RECEIPT_SIZE_BYTES),
});

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = ReceiptUploadRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Comprobante inválido. Usa PNG, JPG, WEBP o PDF (máx. 5 MB).', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  if (!isCloudModeEnabled()) {
    return Response.json({ mode: 'offline', directInline: true }, { status: 200 });
  }

  const auth = await resolveCloudTenantContext();
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { storageKey, signedUrl } = await createSignedBucketUploadUrl({
      tenantId: auth.context.tenantId,
      fileName: parsed.data.fileName,
      bucket: PAYMENT_RECEIPTS_BUCKET,
      maxFileBytes: MAX_RECEIPT_SIZE_BYTES,
      defaultFileName: 'comprobante.bin',
      errorMessage: 'No se pudo generar URL de subida para el comprobante.',
      createClient: createSupabaseAdminClient,
    });

    return Response.json(
      { mode: 'cloud', directInline: false, storageKey, signedUrl },
      { status: 200 },
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'No se pudo generar URL de subida para el comprobante.' },
      { status: 500 },
    );
  }
}
