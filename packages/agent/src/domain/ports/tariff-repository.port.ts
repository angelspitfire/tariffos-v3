import type { TariffCandidateRecord } from '../../lib/pipeline/types.js';

/**
 * Hexagonal repository port for official tariff schedule retrieval,
 * digit-by-digit verification, and sibling subheading expansion.
 */
export interface TariffRepositoryPort {
  searchCandidates(countryCode: string, query: string): Promise<TariffCandidateRecord[]>;
  searchVectorCandidates?(countryCode: string, query: string): Promise<TariffCandidateRecord[]>;
  expandSiblingSubheadings?(
    countryCode: string,
    hsPrefixes: string[],
  ): Promise<TariffCandidateRecord[]>;
  verifyHsCode(countryCode: string, hsCode: string): Promise<TariffCandidateRecord | null>;
}
