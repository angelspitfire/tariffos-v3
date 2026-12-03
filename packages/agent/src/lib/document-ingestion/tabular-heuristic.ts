const MIN_STRUCTURED_TEXT_CHARS = 40;
const TABULAR_RATIO_THRESHOLD = 0.6;

function hasConsistentTabularShape(lines: readonly string[], sep: '|' | '\t' | ','): boolean {
  const counts = lines.map((line) => {
    const normalized = sep === ',' ? line.replace(/\$\s*\d{1,3}(?:,\d{3})+/g, '0') : line;
    return normalized.split(sep).length;
  });
  const firstCols = counts[0] ?? 1;
  const minCols = sep === ',' ? 3 : 2;
  if (firstCols < minCols) return false;
  const matching = counts.filter((c) => c === firstCols).length;
  return matching / lines.length >= TABULAR_RATIO_THRESHOLD;
}

/**
 * Returns true when invoice text is too sparse (scanned PDF) or unstructured prose/multi-line
 * layout rather than clean delimited rows, warranting LLM/VLM extraction.
 */
export function shouldUseLlmInvoiceExtraction(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (trimmed.length < MIN_STRUCTURED_TEXT_CHARS) return true;

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return true;

  for (const sep of ['|', '\t', ','] as const) {
    if (hasConsistentTabularShape(lines, sep)) {
      return false;
    }
  }
  return true;
}
