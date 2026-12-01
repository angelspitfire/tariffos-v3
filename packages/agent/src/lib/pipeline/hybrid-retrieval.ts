import { digits } from '../util/code.js';
import { filterLegalNotesByChapter } from './legal-notes-filter.js';
import { expandSiblingsForRgi } from './sibling-expansion.js';
import type { PipelinePorts, TariffCandidateRecord } from './types.js';

export { expandSiblingsForRgi, filterLegalNotesByChapter };

export const RRF_K = 60;
export const DEFAULT_HYBRID_LIMIT = 12;
export const MIN_VECTOR_SIMILARITY = 0.3;
export const MAX_FUSED_SCORE = 0.84;
const EXACT_MATCH_SCORE_THRESHOLD = 0.92;
const DUAL_LIST_SIGNAL_BONUS = 0.08;

export interface HybridFusionOptions {
  k?: number;
  vectorWeight?: number;
  lexicalWeight?: number;
  limit?: number;
}

interface FusedEntry {
  record: TariffCandidateRecord;
  rrfScore: number;
  vectorScore?: number;
  lexicalScore?: number;
  hasVector: boolean;
  hasLexical: boolean;
}

function mergeTariffMetadata(
  existing: TariffCandidateRecord,
  incoming: TariffCandidateRecord,
  preferIncoming: boolean,
): TariffCandidateRecord {
  const primary = preferIncoming ? incoming : existing;
  const secondary = preferIncoming ? existing : incoming;
  return {
    hsCode: primary.hsCode.includes('.') ? primary.hsCode : secondary.hsCode,
    description: primary.description || secondary.description,
    adValoremRate: primary.adValoremRate ?? secondary.adValoremRate,
    ivaRate: primary.ivaRate ?? secondary.ivaRate,
    unit: primary.unit || secondary.unit,
    legalRegime: primary.legalRegime ?? secondary.legalRegime,
    prohibited: Boolean(primary.prohibited || secondary.prohibited),
    permits: primary.permits?.length ? primary.permits : secondary.permits,
    score: primary.score ?? secondary.score,
    customsFeeRate: primary.customsFeeRate ?? secondary.customsFeeRate,
    isBK: primary.isBK ?? secondary.isBK,
    isBIT: primary.isBIT ?? secondary.isBIT,
  };
}

/**
 * Pure Reciprocal Rank Fusion (RRF) combiner merging vector (`TariffNodeEmbedding`)
 * and lexical FTS (`NationalTariff`) ranked candidate lists.
 * Scores are normalized into `(0, 1]` relative to the theoretical max RRF score
 * when a candidate ranks #1 in both lists.
 */
function sanitizeUnitScore(score?: number): number | undefined {
  return typeof score === 'number' && Number.isFinite(score)
    ? Math.max(0, Math.min(1, score))
    : undefined;
}

function accumulateRankedList(
  byKey: Map<string, FusedEntry>,
  candidates: TariffCandidateRecord[],
  weight: number,
  k: number,
  source: 'vector' | 'lexical',
): void {
  candidates.forEach((candidate, rank) => {
    const key = digits(candidate.hsCode) || candidate.hsCode.trim();
    if (!key) return;
    const contrib = weight / (k + rank + 1);
    const cleanScore = sanitizeUnitScore(candidate.score);
    const existing = byKey.get(key);
    if (existing) {
      if ((source === 'vector' && existing.hasVector) || (source === 'lexical' && existing.hasLexical)) {
        return;
      }
      existing.rrfScore += contrib;
      if (source === 'vector') {
        existing.hasVector = true;
        existing.vectorScore = existing.vectorScore ?? cleanScore;
      } else {
        existing.hasLexical = true;
        existing.lexicalScore = existing.lexicalScore ?? cleanScore;
        existing.record = mergeTariffMetadata(existing.record, candidate, true);
      }
      return;
    }
    byKey.set(key, {
      record: candidate,
      rrfScore: contrib,
      vectorScore: source === 'vector' ? cleanScore : undefined,
      lexicalScore: source === 'lexical' ? cleanScore : undefined,
      hasVector: source === 'vector',
      hasLexical: source === 'lexical',
    });
  });
}

function computeCalibratedScore(entry: FusedEntry, maxPossible: number): number {
  const normalized = maxPossible > 0 ? entry.rrfScore / maxPossible : 0;
  if (typeof entry.lexicalScore === 'number' && entry.lexicalScore >= EXACT_MATCH_SCORE_THRESHOLD) {
    return Number(Math.max(0, Math.min(1, entry.lexicalScore)).toFixed(4));
  }
  const hasAnySignal = typeof entry.vectorScore === 'number' || typeof entry.lexicalScore === 'number';
  const maxSignal = Math.max(entry.vectorScore ?? 0, entry.lexicalScore ?? 0);
  const signalBound = entry.hasVector && entry.hasLexical ? maxSignal + DUAL_LIST_SIGNAL_BONUS : maxSignal;
  const bounded = hasAnySignal ? Math.min(normalized, signalBound) : normalized;
  const clamped = Math.max(0, Math.min(MAX_FUSED_SCORE, bounded));
  return Number((Number.isFinite(clamped) ? clamped : 0).toFixed(4));
}

export function fuseHybridTariffCandidates(
  vectorCandidates: TariffCandidateRecord[],
  lexicalCandidates: TariffCandidateRecord[],
  options: HybridFusionOptions = {},
): TariffCandidateRecord[] {
  const k = options.k ?? RRF_K;
  const vectorWeight = options.vectorWeight ?? 1;
  const lexicalWeight = options.lexicalWeight ?? 1;
  const limit = options.limit ?? DEFAULT_HYBRID_LIMIT;

  const filteredVector =
    lexicalCandidates.length > 0
      ? vectorCandidates.filter(
          (candidate) =>
            typeof candidate.score !== 'number' ||
            (Number.isFinite(candidate.score) && candidate.score >= MIN_VECTOR_SIMILARITY),
        )
      : vectorCandidates;

  const byKey = new Map<string, FusedEntry>();
  accumulateRankedList(byKey, filteredVector, vectorWeight, k, 'vector');
  accumulateRankedList(byKey, lexicalCandidates, lexicalWeight, k, 'lexical');

  const maxPossible = (vectorWeight + lexicalWeight) / (k + 1);
  return Array.from(byKey.values())
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, limit)
    .map((entry) => ({
      ...entry.record,
      score: computeCalibratedScore(entry, maxPossible),
    }));
}

/**
 * Runs lexical FTS retrieval and optional `pgvector` candidate retrieval in parallel,
 * fusing both ranked lists via RRF and falling back gracefully to lexical on errors.
 */
export async function retrieveHybridCandidates(
  ports: Pick<PipelinePorts, 'searchTariffCandidates' | 'searchVectorCandidates'>,
  countryCode: string,
  query: string,
  options?: HybridFusionOptions,
): Promise<TariffCandidateRecord[]> {
  if (!ports.searchVectorCandidates) {
    return ports.searchTariffCandidates(countryCode, query);
  }

  const [lexicalCandidates, vectorCandidates] = await Promise.all([
    ports.searchTariffCandidates(countryCode, query),
    ports.searchVectorCandidates(countryCode, query).catch(() => [] as TariffCandidateRecord[]),
  ]);

  if (vectorCandidates.length === 0) {
    return lexicalCandidates;
  }

  return fuseHybridTariffCandidates(vectorCandidates, lexicalCandidates, options);
}
