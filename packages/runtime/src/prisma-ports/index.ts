export {
  createQueryEmbeddingCache,
  embedQueryVectorWithAiClient,
  type QueryEmbeddingFn,
} from './query-embedding.js';
export {
  SEMANTIC_TIER0_THRESHOLD,
  embedProductMasterText,
  saveProductMasterEmbedding,
  searchProductMasterSemantic,
} from './product-master-embedding.js';
export { findTenantSkuPrecedent } from './tier0-lookup.js';
export { verifyHsCodeAgainstPrisma } from './prisma-tariff-verify.js';
export {
  allowsChapter98,
  collectAncestorPrefixes,
  computeFtsScore,
  countDirectTermHits,
  type FtsGroupRow,
} from './tariff-fts-terms.js';
export {
  buildSpanishOrTsQuery,
  extractHsPrefixHint,
  extractSearchTerms,
  searchTariffCandidatesFts,
} from './tariff-fts.js';
export { searchTariffCandidatesVector } from './tariff-vector.js';
export {
  fetchSiblingSubheadings,
  selectSubheadingLeavesWithResiduals,
} from './tariff-siblings.js';
export {
  createPrismaTariffReadPorts,
  createPrismaTariffReadPortsWithAdapters,
  type PrismaTariffReadAdapters,
  type TariffReadPorts,
} from './prisma-tariff-read-ports.js';
export {
  createPrismaPipelinePorts,
  createPrismaPipelinePortsWithAdapters,
  type PrismaPipelinePortAdapters,
  type PrismaPipelinePortOptions,
} from './prisma-ports.js';
