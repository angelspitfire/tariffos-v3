import type { PipelinePorts, RgiLlmRuntimeOverride } from '@tariffos/agent';
import {
  createPrismaPipelinePortsWithAdapters,
  type PrismaPipelinePortOptions,
} from '@tariffos/runtime';
import { verifyHsCodeAgainstPrisma } from './prisma-tariff-verify';
import { createQueryEmbeddingCache } from './query-embedding';
import { searchTariffCandidatesFts } from './tariff-fts';
import { fetchSiblingSubheadings } from './tariff-siblings';
import { searchTariffCandidatesVector } from './tariff-vector';
import { findTenantSkuPrecedent } from './tier0-lookup';

export type { PrismaPipelinePortOptions };

/**
 * Hexagonal adapter wiring `@tariffos/agent` PipelinePorts to Prisma/Postgres
 * via `@tariffos/runtime` while preserving local module boundaries for tests.
 */
export function createPrismaPipelinePorts(
  runtimeLlm?: RgiLlmRuntimeOverride,
  options?: PrismaPipelinePortOptions,
): PipelinePorts {
  return createPrismaPipelinePortsWithAdapters(
    {
      createQueryEmbeddingCache,
      findTenantSkuPrecedent,
      searchTariffCandidatesVector,
      searchTariffCandidatesFts,
      fetchSiblingSubheadings,
      verifyHsCodeAgainstPrisma,
    },
    runtimeLlm,
    options,
  );
}
