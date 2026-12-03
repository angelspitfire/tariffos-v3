import type { A2UIBatchItem } from '@tariffos/shared-types';

export interface ReclassifyBatchItemParams {
  description: string;
  countryCode?: string;
  sku?: string;
  answers: Record<string, string>;
}

export async function reclassifyBatchItemClient(
  params: ReclassifyBatchItemParams,
): Promise<Partial<A2UIBatchItem> | null> {
  const response = await fetch('/api/batch/reclassify-item', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      description: params.description,
      countryCode: params.countryCode ?? 'VE',
      sku: params.sku,
      answers: params.answers,
    }),
  });

  if (!response.ok) return null;
  const data = (await response.json()) as Partial<A2UIBatchItem>;
  return data && typeof data.hsCode === 'string' ? data : null;
}
