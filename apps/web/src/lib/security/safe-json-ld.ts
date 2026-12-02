const HTML_UNSAFE_JSON_CHARS: Readonly<Record<string, string>> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/**
 * Serializes structured data (JSON-LD) into an HTML-safe JSON string so that
 * `<`, `>`, `&`, U+2028, and U+2029 cannot break out of `<script type="application/ld+json">`.
 */
export function serializeSafeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (ch) => HTML_UNSAFE_JSON_CHARS[ch] ?? ch,
  );
}
