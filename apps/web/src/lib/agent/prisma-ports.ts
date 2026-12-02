import { prisma } from '@tariffos/database';
import {
  chapterToSectionPath,
  createQueryRewriter,
  createRgiLlmRunner,
  createWebSpecsFetcher,
  defaultProvider,
  fetchWebSpecsFromEnv,
  fuseHybridTariffCandidates,
  hasConfiguredDecisionProvider,
  runRgiWithLlm,
  type DecisionProviderMode,
  type LegalNoteRecord,
  type PipelinePorts,
  type RgiLlmRuntimeOverride,
  type TariffCandidateRecord,
  type WebSearchProviderOverride,
} from '@tariffos/agent';
import { createQueryEmbeddingCache } from './query-embedding';
import { verifyHsCodeAgainstPrisma } from './prisma-tariff-verify';
import { searchTariffCandidatesFts } from './tariff-fts';
import { fetchSiblingSubheadings } from './tariff-siblings';
import { searchTariffCandidatesVector } from './tariff-vector';
import { findTenantSkuPrecedent } from './tier0-lookup';

const MAX_SEARCH_CANDIDATES = 12;
const MAX_LEGAL_NOTES = 16;

function buildHsCodeLookupVariants(hsCode: string): string[] {
  const trimmed = hsCode.trim();
  const compact = trimmed.replace(/[^0-9]/g, '');
  const variants = new Set<string>();
  if (trimmed) variants.add(trimmed);
  if (compact) variants.add(compact);
  if (compact.length === 10) {
    variants.add(
      `${compact.slice(0, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}.${compact.slice(8, 10)}`,
    );
  }
  return Array.from(variants);
}

function buildHsScopeVariants(hsPrefix: string): string[] {
  const compact = hsPrefix.replace(/[^0-9]/g, '');
  if (compact.length < 4) return [];
  const variants = new Set<string>([
    compact.slice(0, 4),
    `${compact.slice(0, 2)}.${compact.slice(2, 4)}`,
  ]);
  if (compact.length >= 6) {
    variants.add(`${compact.slice(0, 4)}.${compact.slice(4, 6)}`);
    variants.add(`${compact.slice(0, 2)}.${compact.slice(2, 4)}.${compact.slice(4, 6)}`);
  }
  if (compact.length >= 8) {
    variants.add(`${compact.slice(0, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}`);
    variants.add(
      `${compact.slice(0, 2)}.${compact.slice(2, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}`,
    );
  }
  if (compact.length >= 10) {
    variants.add(
      `${compact.slice(0, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}.${compact.slice(8, 10)}`,
    );
  }
  return Array.from(variants);
}

export interface PrismaPipelinePortOptions {
  decisionProviderOverride?: DecisionProviderMode;
  webSearchProviderOverride?: WebSearchProviderOverride;
  rethrowRewriteErrors?: boolean;
}

/**
 * Hexagonal adapter wiring @tariffos/agent PipelinePorts to Prisma/Postgres
 * (hybrid `TariffNodeEmbedding` vector + `NationalTariff` FTS) and `@tariffos/ai-client`.
 */
export function createPrismaPipelinePorts(
  runtimeLlm?: RgiLlmRuntimeOverride,
  options?: PrismaPipelinePortOptions,
): PipelinePorts {
  const embedQuery = createQueryEmbeddingCache();
  const candidateCache = new Map<string, Promise<TariffCandidateRecord[]>>();
  const decisionMode = options?.decisionProviderOverride;
  const webSearchMode = options?.webSearchProviderOverride;
  const fetchWebSpecs =
    webSearchMode === 'off'
      ? undefined
      : webSearchMode && webSearchMode !== 'auto'
        ? createWebSpecsFetcher(fetch, undefined, webSearchMode)
        : fetchWebSpecsFromEnv;

  return {
    decisionProvider: hasConfiguredDecisionProvider(decisionMode)
      ? defaultProvider(decisionMode)
      : undefined,
    fetchWebSpecs,

    findSkuPrecedent: (tenantId, skuOrDesc) =>
      findTenantSkuPrecedent(tenantId, skuOrDesc, embedQuery),

    searchTariffCandidates(
      countryCode: string,
      query: string,
    ): Promise<TariffCandidateRecord[]> {
      const cacheKey = `${countryCode}:${query.trim().toLowerCase()}`;
      const cached = candidateCache.get(cacheKey);
      if (cached) return cached;

      const promise = (async () => {
        const [vectorCandidates, lexicalCandidates] = await Promise.all([
          searchTariffCandidatesVector(countryCode, query, MAX_SEARCH_CANDIDATES, embedQuery),
          searchTariffCandidatesFts(countryCode, query, MAX_SEARCH_CANDIDATES),
        ]);
        if (vectorCandidates.length === 0) return lexicalCandidates;
        if (lexicalCandidates.length === 0) return vectorCandidates;
        return fuseHybridTariffCandidates(vectorCandidates, lexicalCandidates, {
          limit: MAX_SEARCH_CANDIDATES,
        });
      })();

      candidateCache.set(cacheKey, promise);
      return promise;
    },

    expandSiblingSubheadings: (countryCode, prefixes) =>
      fetchSiblingSubheadings(countryCode, prefixes),

    rewriteQueryForTariff: createQueryRewriter(runtimeLlm, {
      rethrowOnError: options?.rethrowRewriteErrors,
    }),

    async getLegalNotes(countryCode: string, hsPrefix: string): Promise<LegalNoteRecord[]> {
      const chapter = hsPrefix.replace(/[^0-9]/g, '').slice(0, 2);
      if (!chapter) return [];

      const now = new Date();
      const sectionPath = chapterToSectionPath(chapter);
      const hierarchyPaths = sectionPath ? [chapter, sectionPath] : [chapter];
      const scopeVariants = buildHsScopeVariants(hsPrefix);

      const chunks = await prisma.legalKnowledgeChunk.findMany({
        where: {
          parent: {
            countryCode,
            status: 'PUBLISHED',
            isDerogated: false,
            validFromDate: { lte: now },
            OR: [{ validToDate: null }, { validToDate: { gte: now } }],
          },
          OR: [
            { parent: { hierarchyPath: { in: hierarchyPaths } } },
            ...(scopeVariants.length > 0 ? [{ scope: { hasSome: scopeVariants } }] : []),
          ],
        },
        include: {
          parent: { select: { hierarchyPath: true } },
        },
        orderBy: [{ chunkIndex: 'asc' }, { id: 'asc' }],
        take: MAX_LEGAL_NOTES * 2,
      });

      const scopeSet = new Set(scopeVariants);
      const sortedChunks = chunks
        .sort((a, b) => {
          const aScoped = a.scope?.some((s) => scopeSet.has(s)) ? 0 : 1;
          const bScoped = b.scope?.some((s) => scopeSet.has(s)) ? 0 : 1;
          return aScoped - bScoped;
        })
        .slice(0, MAX_LEGAL_NOTES);

      return sortedChunks.map((chunk) => {
        const ref = chunk.ruleNumber
          ? `${chunk.heading} (Nota ${chunk.ruleNumber})`
          : chunk.heading;
        const parentPath = chunk.parent?.hierarchyPath ?? '';
        return parentPath.startsWith('SEC-')
          ? { ref, text: chunk.content }
          : { ref, text: chunk.content, chapter };
      });
    },

    async verifyHsCode(
      countryCode: string,
      hsCode: string,
    ): Promise<TariffCandidateRecord | null> {
      return verifyHsCodeAgainstPrisma(countryCode, buildHsCodeLookupVariants(hsCode));
    },

    runRgiReasoning: runtimeLlm ? createRgiLlmRunner(runtimeLlm) : runRgiWithLlm,
  };
}
