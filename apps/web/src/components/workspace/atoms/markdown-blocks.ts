import { withStableKeys } from '@/lib/react-keys';
import { isTableDivider, isTableRow, splitTableCells } from './markdown-inline';

export type MarkdownBlock =
  | { key: string; kind: 'code'; codeText: string }
  | { key: string; kind: 'heading'; level: 1 | 2 | 3; text: string }
  | {
      key: string;
      kind: 'table';
      headers: Array<{ key: string; item: string }>;
      rows: Array<{ key: string; cells: Array<{ key: string; item: string }> }>;
    }
  | { key: string; kind: 'list'; ordered: boolean; items: Array<{ key: string; item: string }> }
  | { key: string; kind: 'blockquote'; text: string }
  | { key: string; kind: 'paragraph'; text: string };

function isTableStart(lines: readonly string[], idx: number): boolean {
  return (
    isTableRow((lines[idx] ?? '').trim()) &&
    idx + 1 < lines.length &&
    isTableDivider(lines[idx + 1] ?? '')
  );
}

/** Parses Markdown text into keyed block descriptors for pure React rendering. */
export function parseMarkdownBlocks(text: string): MarkdownBlock[] {
  const lines = text.split('\n');
  const blocks: MarkdownBlock[] = [];
  const blockCounts = new Map<string, number>();
  const nextBlockKey = (prefix: string, content: string): string => {
    const base = `${prefix}:${content.slice(0, 48)}`;
    const count = blockCounts.get(base) ?? 0;
    blockCounts.set(base, count + 1);
    return count === 0 ? base : `${base}#${count}`;
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = (lines[i] ?? '').trim();
    if (!trimmed) {
      i += 1;
      continue;
    }
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      i += 1;
      const codeText = codeLines.join('\n');
      blocks.push({ key: nextBlockKey('code', codeText), kind: 'code', codeText });
      continue;
    }
    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = (heading[1].length <= 1 ? 1 : heading[1].length === 2 ? 2 : 3) as 1 | 2 | 3;
      blocks.push({ key: nextBlockKey('h', heading[2]), kind: 'heading', level, text: heading[2] });
      i += 1;
      continue;
    }
    if (isTableStart(lines, i)) {
      const headers = withStableKeys(splitTableCells(trimmed), (h) => `th:${h}`);
      i += 2;
      const rawRows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i] ?? '')) {
        rawRows.push(splitTableCells(lines[i] ?? ''));
        i += 1;
      }
      const rows = withStableKeys(rawRows, (r) => r.join('|')).map(({ item: row, key }) => ({
        key,
        cells: withStableKeys(row, (c) => `td:${c}`),
      }));
      blocks.push({
        key: nextBlockKey('tbl', headers.map((h) => h.item).join('|')),
        kind: 'table',
        headers,
        rows,
      });
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({
        key: nextBlockKey('ul', items[0] ?? ''),
        kind: 'list',
        ordered: false,
        items: withStableKeys(items, (item) => `li:${item}`),
      });
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({
        key: nextBlockKey('ol', items[0] ?? ''),
        kind: 'list',
        ordered: true,
        items: withStableKeys(items, (item) => `oli:${item}`),
      });
      continue;
    }
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const quoteText = quoteLines.join(' ');
      blocks.push({ key: nextBlockKey('bq', quoteText), kind: 'blockquote', text: quoteText });
      continue;
    }
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^(#{1,3}\s+|[-*]\s+|\d+\.\s+|```|>)/.test((lines[i] ?? '').trim()) &&
      !isTableStart(lines, i)
    ) {
      paraLines.push(lines[i] ?? '');
      i += 1;
    }
    if (paraLines.length === 0) {
      paraLines.push(lines[i] ?? '');
      i += 1;
    }
    const paraText = paraLines.join('\n');
    blocks.push({ key: nextBlockKey('p', paraText), kind: 'paragraph', text: paraText });
  }
  return blocks;
}
