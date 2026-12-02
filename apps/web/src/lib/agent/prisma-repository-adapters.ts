import { db } from '@tariffos/database';
import type {
  BatchFilingLifecycleStatus,
  BatchRepositoryPort,
  LegalKnowledgePort,
  TariffRepositoryPort,
} from '@tariffos/agent';
import { createPrismaPipelinePorts } from './prisma-ports';

export interface PrismaRepositoryBundle {
  tariffRepository: TariffRepositoryPort;
  legalKnowledge: LegalKnowledgePort;
  batchRepository: BatchRepositoryPort;
}

/**
 * Hexagonal repository adapter bundle exposing narrow domain ports backed by
 * Prisma 7 (`db.forTenant` for tenant-scoped data, `db.forSystem` for global catalogs).
 */
export function createPrismaRepositoryPorts(): PrismaRepositoryBundle {
  const pipelinePorts = createPrismaPipelinePorts();

  const tariffRepository: TariffRepositoryPort = {
    searchCandidates: pipelinePorts.searchTariffCandidates,
    searchVectorCandidates: pipelinePorts.searchVectorCandidates,
    expandSiblingSubheadings: pipelinePorts.expandSiblingSubheadings,
    verifyHsCode: pipelinePorts.verifyHsCode,
  };

  const legalKnowledge: LegalKnowledgePort = {
    getLegalNotes: pipelinePorts.getLegalNotes,
    findSkuPrecedent: pipelinePorts.findSkuPrecedent,
  };

  const batchRepository: BatchRepositoryPort = {
    async getFilingSummary(tenantId, filingId) {
      const tenantDb = db.forTenant(tenantId);
      const row = await tenantDb.filing.findFirst({
        where: { id: filingId, tenantId },
        select: { id: true, tenantId: true, status: true, _count: { select: { lines: true } } },
      });
      if (!row) return null;
      const status: BatchFilingLifecycleStatus =
        row.status === 'COMPLETED' || row.status === 'FAILED' || row.status === 'PROCESSING'
          ? row.status
          : 'QUEUED';
      return {
        filingId: row.id,
        tenantId: row.tenantId,
        status,
        totalLines: row._count.lines,
      };
    },
    async markFilingStatus(tenantId, filingId, status) {
      const tenantDb = db.forTenant(tenantId);
      const dbStatus =
        status === 'COMPLETED'
          ? 'REVIEW_REQUIRED'
          : status === 'FAILED'
            ? 'DRAFT'
            : 'PROCESSING';
      await tenantDb.filing.updateMany({
        where: { id: filingId, tenantId },
        data: { status: dbStatus },
      });
    },
    async persistClassifiedLines(tenantId, filingId, lines) {
      const tenantDb = db.forTenant(tenantId);
      await tenantDb.filing.updateMany({
        where: { id: filingId, tenantId },
        data: { status: lines.length > 0 ? 'REVIEW_REQUIRED' : 'DRAFT' },
      });
    },
  };

  return { tariffRepository, legalKnowledge, batchRepository };
}
