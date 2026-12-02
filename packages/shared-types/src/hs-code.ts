const HS_HEADING_DIGITS = 4;
const HS_SUBGROUP_DIGITS = 2;
const MAX_HS_DIGITS = 10;
const MULTI_CODE_SPLIT_RE = /[\/,;]|\s+(?:y|o|vs\.?|al?)\s+/i;

/**
 * Extracts only numeric digits from an HS/NCM tariff code.
 */
export function extractHsDigits(rawCode: string): string {
  return rawCode.replace(/[^0-9]/g, '');
}

/**
 * Formats an HS/NCM tariff code with dot separators (4-digit heading followed by
 * 2-digit groups, capped at 10 digits, e.g. `8471309090` -> `8471.30.90.90`).
 * When multiple codes are passed separated by `/`, `,`, or `;`, formats the first valid code.
 * Returns trimmed input if fewer than 4 digits are present.
 */
export function formatHsCode(rawCode: string): string {
  const trimmed = rawCode.trim();
  const primarySegment =
    trimmed
      .split(MULTI_CODE_SPLIT_RE)
      .find((segment) => extractHsDigits(segment).length >= HS_HEADING_DIGITS) ?? trimmed;
  const digits = extractHsDigits(primarySegment).slice(0, MAX_HS_DIGITS);
  if (digits.length < HS_HEADING_DIGITS) return trimmed;
  if (digits.length === HS_HEADING_DIGITS) return digits;

  const parts = [digits.slice(0, HS_HEADING_DIGITS)];
  for (let i = HS_HEADING_DIGITS; i < digits.length; i += HS_SUBGROUP_DIGITS) {
    parts.push(digits.slice(i, i + HS_SUBGROUP_DIGITS));
  }
  return parts.join('.');
}
