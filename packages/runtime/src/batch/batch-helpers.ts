import { AUTO_APPROVE_CONFIDENCE_THRESHOLD } from '@tariffos/agent';
import type { ClassificationLinePayload } from '@tariffos/shared-types';
import { parseBatchTextToItems } from './batch-text-parser.js';

export { parseBatchTextToItems };

export const DEFAULT_MICRO_BATCH_SIZE = 10;
const AUTO_CLASSIFY_CONFIDENCE_THRESHOLD = AUTO_APPROVE_CONFIDENCE_THRESHOLD;

export interface BatchSummary {
  totalLines: number;
  autoClassifiedCount: number;
  proposedReviewCount: number;
  blockedCount: number;
  pendingMerceologyCount?: number;
  averageConfidencePct: number;
  totalCifUsd: number;
  totalDutiesUsd: number;
  totalIvaUsd: number;
}

export function chunkItems<T>(items: readonly T[], size = DEFAULT_MICRO_BATCH_SIZE): T[][] {
  const safeSize = Math.max(1, Math.floor(size));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildBatchSummary(lines: readonly ClassificationLinePayload[]): BatchSummary {
  if (lines.length === 0) {
    return {
      totalLines: 0,
      autoClassifiedCount: 0,
      proposedReviewCount: 0,
      blockedCount: 0,
      averageConfidencePct: 0,
      totalCifUsd: 0,
      totalDutiesUsd: 0,
      totalIvaUsd: 0,
    };
  }

  let autoClassifiedCount = 0;
  let proposedReviewCount = 0;
  let blockedCount = 0;
  let pendingMerceologyCount = 0;
  let confidenceSum = 0;
  let totalCifUsd = 0;
  let totalDutiesUsd = 0;
  let totalIvaUsd = 0;

  for (const line of lines) {
    confidenceSum += line.confidencePct;
    totalCifUsd += line.duties.cif;
    totalDutiesUsd += line.duties.arancelAmount;
    totalIvaUsd += line.duties.ivaAmount;

    if (line.tierUsed === 'pending_merceology') {
      pendingMerceologyCount += 1;
      proposedReviewCount += 1;
    } else if (line.tierUsed === 'pre_gate_blocked' || line.flags.some((f) => f.type === 'blocking')) {
      blockedCount += 1;
    } else if (line.confidencePct >= AUTO_CLASSIFY_CONFIDENCE_THRESHOLD && line.verifiedAgainstDb) {
      autoClassifiedCount += 1;
    } else {
      proposedReviewCount += 1;
    }
  }

  return {
    totalLines: lines.length,
    autoClassifiedCount,
    proposedReviewCount,
    blockedCount,
    ...(pendingMerceologyCount > 0 ? { pendingMerceologyCount } : {}),
    averageConfidencePct: Math.round(confidenceSum / lines.length),
    totalCifUsd: roundCurrency(totalCifUsd),
    totalDutiesUsd: roundCurrency(totalDutiesUsd),
    totalIvaUsd: roundCurrency(totalIvaUsd),
  };
}
