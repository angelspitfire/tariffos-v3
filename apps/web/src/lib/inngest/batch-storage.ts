import {
  BATCH_INVOICES_BUCKET,
  BatchUploadUrlRequestSchema,
  MAX_BATCH_STORAGE_BYTES,
  SIGNED_UPLOAD_THRESHOLD_BYTES,
  createBatchSignedUploadUrl as createBatchSignedUploadUrlImpl,
  downloadBatchFileFromStorage as downloadBatchFileFromStorageImpl,
} from '@tariffos/runtime';
import { createSupabaseAdminClient } from '../supabase/admin';

export {
  BATCH_INVOICES_BUCKET,
  BatchUploadUrlRequestSchema,
  MAX_BATCH_STORAGE_BYTES,
  SIGNED_UPLOAD_THRESHOLD_BYTES,
};

type StorageClient = ReturnType<typeof import('@tariffos/runtime').createBatchSignedUploadUrl> extends never
  ? never
  : Parameters<typeof createBatchSignedUploadUrlImpl>[2];

export async function createBatchSignedUploadUrl(
  tenantId: string,
  fileName: string,
): Promise<{ storageKey: string; signedUrl: string }> {
  return createBatchSignedUploadUrlImpl(
    tenantId,
    fileName,
    createSupabaseAdminClient as unknown as StorageClient,
  );
}

export async function downloadBatchFileFromStorage(
  storageKey: string,
  expectedTenantId: string,
  fileNameHint?: string,
): Promise<File> {
  return downloadBatchFileFromStorageImpl(
    storageKey,
    expectedTenantId,
    fileNameHint,
    createSupabaseAdminClient as unknown as StorageClient,
  );
}
