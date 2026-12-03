import { extractPdfPagesFromBuffer } from '@tariffos/agent';
import {
  BatchFileExtractionError,
  extractBatchItemsFromFile as extractBatchItemsFromFileImpl,
  type BatchDocumentMetadata,
  type ExtractBatchFileOptions,
  type ExtractedBatchFileResult,
} from '@tariffos/runtime';
import { getActiveLlmRuntimeConfig } from '../admin/llm-settings';

export {
  BatchFileExtractionError,
  type BatchDocumentMetadata,
  type ExtractBatchFileOptions,
  type ExtractedBatchFileResult,
};

/**
 * Extracts normalized batch items from `.xlsx`, `.csv`, `.txt`, `.pdf`, and invoice images,
 * injecting local `@/lib/admin/llm-settings` & `@tariffos/agent` adapters for testability.
 */
export async function extractBatchItemsFromFile(
  file: File,
  options: ExtractBatchFileOptions = {},
): Promise<ExtractedBatchFileResult> {
  return extractBatchItemsFromFileImpl(file, {
    ...options,
    getActiveLlmConfig: options.getActiveLlmConfig ?? getActiveLlmRuntimeConfig,
    extractPdfPages: options.extractPdfPages ?? extractPdfPagesFromBuffer,
  });
}
