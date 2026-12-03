import { prisma } from '@tariffos/database';
import {
  chapterToSectionPath,
  fuseHybridTariffCandidates,
  type LegalNoteRecord,
  type PipelinePorts,
  type SkuPrecedentRecord,
  type TariffCandidateRecord,
} from '@tariffos/agent';
import { createQueryEmbeddingCache, type QueryEmbeddingFn } from './query-embedding.js';
import {
  buildHsCodeLookupVariants,
  buildHsScopeVariants,
  verifyHsCodeAgainstPrisma,
} from './prisma-tariff-verify.js';
import { searchTariffCandidatesFts } from './tariff-fts.js';
import { fetchSiblingSubheadings } from './tariff-siblings.js';
import { searchTariffCandidatesVector } from './tariff-vector.js';
import { findTenantSkuPrecedent } from './tier0-lookup.js';

const MAX_SEARCH_CANDIDATES = 12;
const MAX_LEGAL_NOTES = 16;

export interface LegalKnowledgeChunkRow {
  heading: string;
  ruleNumber: string | null;
  content: string;
  scope: string[];
  parent: { hierarchyPath: string } | null;
}

export interface PrismaTariffReadAdapters {
  createQueryEmbeddingCache: typeof createQueryEmbeddingCache;
  findTenantSkuPrecedent: (
    tenantId: string,
    skuOrDesc: string,
    embedQueryFn?: QueryEmbeddingFn,
  ) => Promise<SkuPrecedentRecord | null>;
  searchTariffCandidatesVector: typeof searchTariffCandidatesVector;
  searchTariffCandidatesFts: typeof searchTariffCandidatesFts;
  fetchSiblingSubheadings: typeof fetchSiblingSubheadings;
  verifyHsCodeAgainstPrisma: typeof verifyHsCodeAgainstPrisma;
  findLegalKnowledgeChunks?: (params: {
    countryCode: string;
    hierarchyPaths: string[];
    scopeVariants: string[];
    now: Date;
    take: number;
  }) => Promise<LegalKnowledgeChunkRow[]>;
}

export type TariffReadPorts = Pick<
  PipelinePorts,
  'findSkuPrecedent' | 'searchTariffCandidates' | 'expandSiblingSubheadings' | 'getLegalNotes' | 'verifyHsCode'
>;

async function defaultFindLegalKnowledgeChunks(params: {
  countryCode: string;
  hierarchyPaths: string[];
  scopeVariants: string[];
  now: Date;
  take: number;
}): Promise<LegalKnowledgeChunkRow[]> {
  return prisma.legalKnowledgeChunk.findMany({
    where: {
      parent: {
        countryCode: params.countryCode,
        status: 'PUBLISHED',
        isDerogated: false,
        validFromDate: { lte: params.now },
        OR: [{ validToDate: null }, { validToDate: { gte: params.now } }],
      },
      OR: [
        { parent: { hierarchyPath: { in: params.hierarchyPaths } } },
        ...(params.scopeVariants.length > 0 ? [{ scope: { hasSome: params.scopeVariants } }] : []),
      ],
    },
    include: { parent: { select: { hierarchyPath: true } } },
    orderBy: [{ chunkIndex: 'asc' }, { id: 'asc' }],
    take: params.take,
  });
}

export const DEFAULT_TARIFF_READ_ADAPTERS: PrismaTariffReadAdapters = {
  createQueryEmbeddingCache,
  findTenantSkuPrecedent,
  searchTariffCandidatesVector,
  searchTariffCandidatesFts,
  fetchSiblingSubheadings,
  verifyHsCodeAgainstPrisma,
  findLegalKnowledgeChunks: defaultFindLegalKnowledgeChunks,
};

/**
 * Lightweight DB/hybrid retrieval port builder that avoids instantiating LLM
 * runners, query rewriters, or merceology evaluators for read/verify tools.
 */
export function createPrismaTariffReadPortsWithAdapters(
  adapters: PrismaTariffReadAdapters,
): TariffReadPorts {
  const embedQuery = adapters.createQueryEmbeddingCache();
  const candidateCache = new Map<string, Promise<TariffCandidateRecord[]>>();

  return {
    findSkuPrecedent: (tenantId, skuOrDesc) =>
      adapters.findTenantSkuPrecedent(tenantId, skuOrDesc, embedQuery),

    searchTariffCandidates(countryCode: string, query: string): Promise<TariffCandidateRecord[]> {
      const cacheKey = `${countryCode}:${query.trim().toLowerCase()}`;
      const cached = candidateCache.get(cacheKey);
      if (cached) return cached;

      const promise = (async () => {
        const [vectorCandidates, lexicalCandidates] = await Promise.all([
          adapters.searchTariffCandidatesVector(countryCode, query, MAX_SEARCH_CANDIDATES, embedQuery),
          adapters.searchTariffCandidatesFts(countryCode, query, MAX_SEARCH_CANDIDATES),
        ]);
        if (vectorCandidates.length === 0) return lexicalCandidates;
        if (lexicalCandidates.length === 0) return vectorCandidates;
        return fuseHybridTariffCandidates(vectorCandidates, lexicalCandidates, { limit: MAX_SEARCH_CANDIDATES });
      })();

      candidateCache.set(cacheKey, promise);
      return promise;
    },

    expandSiblingSubheadings: (countryCode, prefixes) =>
      adapters.fetchSiblingSubheadings(countryCode, prefixes),

    async getLegalNotes(countryCode: string, hsPrefix: string): Promise<LegalNoteRecord[]> {
      const chapter = hsPrefix.replace(/[^0-9]/g, '').slice(0, 2);
      if (!chapter) return [];

      const now = new Date();
      const sectionPath = chapterToSectionPath(chapter);
      const hierarchyPaths = sectionPath ? [chapter, sectionPath] : [chapter];
      const scopeVariants = buildHsScopeVariants(hsPrefix);

      const findChunks = adapters.findLegalKnowledgeChunks ?? defaultFindLegalKnowledgeChunks;
      const chunks = await findChunks({
        countryCode,
        hierarchyPaths,
        scopeVariants,
        now,
        take: MAX_LEGAL_NOTES * 2,
      });

      const scopeSet = new Set(scopeVariants);
      const sorted = chunks
        .sort((a, b) => (a.scope?.some((s) => scopeSet.has(s)) ? 0 : 1) - (b.scope?.some((s) => scopeSet.has(s)) ? 0 : 1))
        .slice(0, MAX_LEGAL_NOTES);

      return sorted.map((chunk) => {
        const ref = chunk.ruleNumber ? `${chunk.heading} (Nota ${chunk.ruleNumber})` : chunk.heading;
        const parentPath = chunk.parent?.hierarchyPath ?? '';
        return parentPath.startsWith('SEC-') ? { ref, text: chunk.content } : { ref, text: chunk.content, chapter };
      });
    },

    verifyHsCode: (countryCode, hsCode) =>
      adapters.verifyHsCodeAgainstPrisma(countryCode, buildHsCodeLookupVariants(hsCode)),
  };
}

export function createPrismaTariffReadPorts(): TariffReadPorts {
  return createPrismaTariffReadPortsWithAdapters(DEFAULT_TARIFF_READ_ADAPTERS);
}
