import { CONTENT_WIDTH } from './pdf-layout';

export function wrapPdfText(text: string, fontSize: number, maxWidth = CONTENT_WIDTH): string[] {
  const approxCharWidth = fontSize * 0.51;
  const maxChars = Math.max(12, Math.floor(maxWidth / approxCharWidth));
  const paragraphs = text.replace(/\r/g, '').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word.length > maxChars ? `${word.slice(0, maxChars - 1)}-` : word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}
