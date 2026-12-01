import { digits } from '../util/code.js';
import { MAX_CANDIDATES_FOR_LLM, type PipelinePorts, type TariffCandidateRecord } from './types.js';

const MAX_SIBLING_PREFIXES = 3;
const TOP_PRIORITY_PREFIXES = 2;
const TOP_RETRIEVED_CAP = 12;
const MAX_HEADING_SIBLINGS = 6;
const RESIDUAL_CODE_PATTERN = /^\d{6}(?:(?:[1-9]9|9\d)\d{2}|\d{2}(?:[1-9]9|9\d))$/;
const RESIDUAL_LEAF_DESC_PATTERN = /^(?:los|las)\s+dem[aá]s\b/i;

/** Detects NCM/VE residual 10-digit items (.19/.29..99/.90 or leaf starting with "Los/Las demás"). */
export function isResidualSubheadingLeaf(row: { hsCode: string; description: string }): boolean {
  const cleanDigits = digits(row.hsCode);
  const leafDesc = row.description.split('›').pop()?.trim() ?? '';
  return (
    RESIDUAL_CODE_PATTERN.test(cleanDigits) ||
    RESIDUAL_LEAF_DESC_PATTERN.test(leafDesc)
  );
}

/** Reserves residual ".x9/.9x / Los demás" leaves before capping a subheading, keeping hsCode ASC order. */
export function selectSubheadingLeavesWithResiduals<
  T extends { hsCode: string; description: string },
>(rows: readonly T[], cap: number): T[] {
  if (cap <= 0) return [];
  if (rows.length <= cap) return [...rows];
  const residuals: T[] = [];
  const specifics: T[] = [];
  for (const row of rows) {
    if (isResidualSubheadingLeaf(row)) residuals.push(row);
    else specifics.push(row);
  }
  const picked = residuals.slice(0, cap);
  for (const row of specifics) {
    if (picked.length >= cap) break;
    picked.push(row);
  }
  return picked.sort((a, b) => a.hsCode.localeCompare(b.hsCode));
}

/**
 * Expands up to 3 unique 6-digit NCM/HS sibling prefixes before Tier 2 RGI 6 reasoning,
 * prioritizing top-2 subheading siblings, residual lines, and trailing retrieved items inside MAX_CANDIDATES_FOR_LLM.
 */
export async function expandSiblingsForRgi(
  ports: Pick<PipelinePorts, 'expandSiblingSubheadings'>,
  countryCode: string,
  candidates: TariffCandidateRecord[],
): Promise<TariffCandidateRecord[]> {
  if (!ports.expandSiblingSubheadings || candidates.length === 0) return candidates;
  const siblingPrefixes = Array.from(
    new Set(candidates.map((c) => digits(c.hsCode).slice(0, 6)).filter((p) => p.length === 6)),
  ).slice(0, MAX_SIBLING_PREFIXES);
  if (siblingPrefixes.length === 0) return candidates;

  const siblings = await ports
    .expandSiblingSubheadings(countryCode, siblingPrefixes)
    .catch(() => [] as TariffCandidateRecord[]);

  const baseCandidates = candidates.slice(0, TOP_RETRIEVED_CAP);
  const seen = new Set(baseCandidates.map((c) => digits(c.hsCode)));
  const primarySet = new Set(siblingPrefixes.slice(0, TOP_PRIORITY_PREFIXES));
  const topHeading4 = siblingPrefixes[0]?.slice(0, 4) ?? '';

  const primaryResiduals: TariffCandidateRecord[] = [];
  const sameHeadingSub6Siblings: TariffCandidateRecord[] = [];
  const seenHeadingSub6 = new Set(primarySet);
  const primarySpecifics: TariffCandidateRecord[] = [];
  const otherSiblings: TariffCandidateRecord[] = [];

  for (const s of siblings) {
    const key = digits(s.hsCode);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const sub6 = key.slice(0, 6);
    if (primarySet.has(sub6)) {
      if (isResidualSubheadingLeaf(s)) primaryResiduals.push(s);
      else primarySpecifics.push(s);
    } else if (
      topHeading4.length === 4 &&
      key.startsWith(topHeading4) &&
      !seenHeadingSub6.has(sub6) &&
      sameHeadingSub6Siblings.length < MAX_HEADING_SIBLINGS
    ) {
      seenHeadingSub6.add(sub6);
      sameHeadingSub6Siblings.push(s);
    } else {
      otherSiblings.push(s);
    }
  }

  const trailingRetrieved = candidates.slice(TOP_RETRIEVED_CAP).filter((c) => {
    const key = digits(c.hsCode);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return [
    ...baseCandidates,
    ...primaryResiduals,
    ...sameHeadingSub6Siblings,
    ...primarySpecifics,
    ...trailingRetrieved,
    ...otherSiblings,
  ].slice(0, MAX_CANDIDATES_FOR_LLM);
}
