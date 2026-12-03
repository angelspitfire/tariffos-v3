import { Prisma, ancestryOf, composeDocument, prisma } from '@tariffos/database';
import type { TariffCandidateRecord } from '@tariffos/agent';
import {
  allowsChapter98,
  buildSpanishOrTsQuery,
  collectAncestorPrefixes,
  computeFtsScore,
  countDirectTermHits,
  extractHsPrefixHint,
  extractSearchTerms,
  type FtsGroupRow,
} from './tariff-fts-terms.js';

export { buildSpanishOrTsQuery, extractHsPrefixHint, extractSearchTerms };

const DEFAULT_AD_VALOREM_FALLBACK = 0;
const DEFAULT_IVA_FALLBACK = 16;
const DEFAULT_UNIT = 'u';
const DEFAULT_LIMIT = 12;
const FTS_SEED_LIMIT = 10;
const MAX_EXPANSION_PREFIXES = 6;
const PRIMARY_GROUP_LEAF_CAP = 8;
const SECONDARY_GROUP_LEAF_CAP = 4;

export async function searchTariffCandidatesFts(
  countryCode: string,
  query: string,
  limit = DEFAULT_LIMIT,
): Promise<TariffCandidateRecord[]> {
  const terms = extractSearchTerms(query);
  const hint = extractHsPrefixHint(query);
  const allowCh98 = allowsChapter98(query);
  const ch98Clause = allowCh98 ? Prisma.empty : Prisma.sql`AND nt."hsCode" NOT LIKE '98%'`;

  const groupRows: FtsGroupRow[] = terms.length > 0
    ? await prisma.$queryRaw<FtsGroupRow[]>(Prisma.sql`
        WITH terms AS (SELECT unnest(${terms}::text[]) AS term),
        node_hits AS (
          SELECT nt."hsCode",
                 left(nt."hsCode", 6) AS grp6,
                 terms.term
          FROM "NationalTariff" nt
          JOIN terms ON to_tsvector('spanish', translate(nt."description", 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'))
                        @@ plainto_tsquery('spanish', terms.term)
          WHERE nt."countryCode" = ${countryCode}
            AND nt."isActive" = true
            AND nt."isDerogated" = false
            ${ch98Clause}
          UNION
          SELECT nt."hsCode",
                 left(nt."hsCode", 6) AS grp6,
                 terms.term
          FROM "TariffNodeEmbedding" e
          JOIN "NationalTariff" nt
            ON nt."countryCode" = e."countryCode"
           AND nt."hsCode" = e."hsCode"
          JOIN terms ON to_tsvector('spanish', translate(e."document", 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'))
                        @@ plainto_tsquery('spanish', terms.term)
          WHERE e."countryCode" = ${countryCode}
            AND nt."isActive" = true
            AND nt."isDerogated" = false
            ${ch98Clause}
        ),
        active_groups AS (
          SELECT DISTINCT grp6 FROM node_hits WHERE length(grp6) = 6
          UNION
          SELECT DISTINCT left(nt."hsCode", 6) AS grp6
          FROM "NationalTariff" nt
          JOIN (SELECT DISTINCT "hsCode" AS prefix FROM node_hits WHERE length("hsCode") < 6) p
            ON nt."hsCode" LIKE p.prefix || '%'
          WHERE nt."countryCode" = ${countryCode}
            AND nt."isActive" = true
            AND nt."isDerogated" = false
            ${ch98Clause}
            AND length(nt."hsCode") >= 6
        ),
        group_scores AS (
          SELECT ag.grp6,
                 count(DISTINCT nh.term)::int AS distinct_terms,
                 count(nh.term)::int AS node_matches
          FROM active_groups ag
          JOIN node_hits nh
            ON nh.grp6 = ag.grp6
            OR (length(nh."hsCode") < 6 AND ag.grp6 LIKE nh."hsCode" || '%')
          GROUP BY ag.grp6
        )
        SELECT grp6, distinct_terms, node_matches
        FROM group_scores
        ORDER BY distinct_terms DESC, node_matches DESC, grp6 ASC
        LIMIT ${FTS_SEED_LIMIT}
      `)
    : [];

  const groupMap = new Map<string, FtsGroupRow>();
  const expansionPrefixSet = new Set<string>(hint ? [hint] : []);

  for (const row of groupRows) {
    if (!groupMap.has(row.grp6)) groupMap.set(row.grp6, row);
    expansionPrefixSet.add(row.grp6);
    if (expansionPrefixSet.size >= MAX_EXPANSION_PREFIXES) break;
  }

  const expansionPrefixes = Array.from(expansionPrefixSet);
  if (expansionPrefixes.length === 0) return [];

  const leaves = await prisma.nationalTariff.findMany({
    where: {
      countryCode,
      isActive: true,
      isDerogated: false,
      ...(allowCh98 ? {} : { NOT: { hsCode: { startsWith: '98' } } }),
      OR: expansionPrefixes.map((prefix) => ({ hsCode: { startsWith: prefix } })),
    },
    orderBy: { hsCode: 'asc' },
    take: limit * 10,
  });

  const leafRows = leaves.filter((row) => row.hsCode.replace(/[^0-9]/g, '').length === 10);
  const pool = leafRows.length > 0 ? leafRows : leaves;
  const deduped = Array.from(new Map(pool.map((row) => [row.hsCode, row])).values());

  const prefixOrder = new Map(expansionPrefixes.map((p, idx) => [p, idx]));
  const matchPrefix = (hsCode: string) => {
    for (const [prefix, idx] of prefixOrder) {
      if (hsCode.startsWith(prefix)) return { prefix, idx };
    }
    return { prefix: hsCode.slice(0, 6), idx: expansionPrefixes.length };
  };

  const directHitsByCode = new Map(
    deduped.map((row) => [row.hsCode, countDirectTermHits(row.description, terms)]),
  );

  deduped.sort((a, b) => {
    const exactDiff = (hint && b.hsCode === hint ? 1 : 0) - (hint && a.hsCode === hint ? 1 : 0);
    if (exactDiff !== 0) return exactDiff;
    const directDiff = (directHitsByCode.get(b.hsCode) ?? 0) - (directHitsByCode.get(a.hsCode) ?? 0);
    if (directDiff !== 0) return directDiff;
    const ra = matchPrefix(a.hsCode).idx;
    const rb = matchPrefix(b.hsCode).idx;
    if (ra !== rb) return ra - rb;
    return b.hsCode.localeCompare(a.hsCode);
  });

  const perPrefixCount = new Map<string, number>();
  const selected = deduped.filter((row) => {
    const { prefix, idx } = matchPrefix(row.hsCode);
    const cap = idx === 0 ? PRIMARY_GROUP_LEAF_CAP : SECONDARY_GROUP_LEAF_CAP;
    const count = perPrefixCount.get(prefix) ?? 0;
    if (count >= cap) return false;
    perPrefixCount.set(prefix, count + 1);
    return true;
  }).slice(0, limit);

  if (selected.length === 0) return [];

  const ancestorCodes = collectAncestorPrefixes(selected.map((r) => r.hsCode));
  const ancestors =
    ancestorCodes.length > 0
      ? await prisma.nationalTariff.findMany({
          where: { countryCode, hsCode: { in: ancestorCodes } },
          select: { hsCode: true, description: true },
        })
      : [];

  const byCode = new Map(ancestors.map((a) => [a.hsCode, a.description]));

  return selected.map((row, idx) => {
    const { prefix } = matchPrefix(row.hsCode);
    const group = groupMap.get(prefix);
    const composed = composeDocument(ancestryOf(row.hsCode, byCode), row.description);
    return {
      hsCode: row.hsCode,
      description: composed || row.description,
      adValoremRate: row.adValorem ?? DEFAULT_AD_VALOREM_FALLBACK,
      ivaRate: row.iva ?? DEFAULT_IVA_FALLBACK,
      unit: DEFAULT_UNIT,
      legalRegime: row.legalNotes,
      prohibited: row.legalNotes?.toLowerCase().includes('prohibid') ?? false,
      score: computeFtsScore(row.hsCode, hint, group, terms.length, idx),
    };
  });
}
