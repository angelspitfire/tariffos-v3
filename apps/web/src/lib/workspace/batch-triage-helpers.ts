import type { A2UIBatchItem } from '@tariffos/shared-types';
import type { BatchStatusFilter } from '@/components/workspace/molecules/BatchTriageToolbar';

export const HIGH_CONFIDENCE_AUTO_APPROVE_PCT = 85;

export function isHighConfidenceAutoApprovable(item: A2UIBatchItem): boolean {
  return (
    item.status === 'needs_review' &&
    ((item.confidencePct ?? 0) >= HIGH_CONFIDENCE_AUTO_APPROVE_PCT || item.confidenceLevel === 'Alto') &&
    !(item.clarifyingQuestions?.length)
  );
}

export function filterBatchItems(
  items: readonly A2UIBatchItem[],
  statusFilter: BatchStatusFilter,
  searchQuery: string,
): A2UIBatchItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (!q) return true;
    return (
      item.description.toLowerCase().includes(q) ||
      (item.skuOrRef?.toLowerCase().includes(q) ?? false) ||
      item.hsCode.toLowerCase().includes(q)
    );
  });
}

export function mergeBatchOverrides(
  prevOverrides: Record<number, Partial<A2UIBatchItem>>,
  patchByLine: Record<number, Partial<A2UIBatchItem>>,
): Record<number, Partial<A2UIBatchItem>> {
  const merged = { ...prevOverrides };
  for (const [lineKey, patch] of Object.entries(patchByLine)) {
    const line = Number(lineKey);
    merged[line] = { ...prevOverrides[line], ...patch };
  }
  return merged;
}
