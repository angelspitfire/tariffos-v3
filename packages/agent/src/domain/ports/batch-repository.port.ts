import type { ClassificationLinePayload } from '@tariffos/shared-types';

export type BatchFilingLifecycleStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED';

export interface BatchFilingSummaryRecord {
  filingId: string;
  tenantId: string;
  status: BatchFilingLifecycleStatus;
  totalLines: number;
}

/**
 * Hexagonal repository port for tenant-scoped batch filing persistence
 * (always implemented over `db.forTenant(tenantId)`).
 */
export interface BatchRepositoryPort {
  getFilingSummary(
    tenantId: string,
    filingId: string,
  ): Promise<BatchFilingSummaryRecord | null>;
  markFilingStatus(
    tenantId: string,
    filingId: string,
    status: BatchFilingLifecycleStatus,
  ): Promise<void>;
  persistClassifiedLines(
    tenantId: string,
    filingId: string,
    lines: ClassificationLinePayload[],
  ): Promise<void>;
}
