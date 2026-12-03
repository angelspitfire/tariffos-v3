export interface ScrollWordToken {
  id: string;
  word: string;
  range: [number, number];
  hasTrailingSpace: boolean;
}

/**
 * Splits a statement into stable character-offset word tokens and scroll ranges.
 */
export function tokenizeScrollWords(text: string): ScrollWordToken[] {
  const words = text.split(' ');
  const total = words.length;
  const tokens: ScrollWordToken[] = [];
  let offset = 0;

  for (let i = 0; i < total; i += 1) {
    const word = words[i] ?? '';
    const start = i / total;
    const end = Math.min(1, start + 1 / total + 0.12);
    tokens.push({
      id: `${offset}:${word}`,
      word,
      range: [start, end],
      hasTrailingSpace: i < total - 1,
    });
    offset += word.length + 1;
  }

  return tokens;
}
