'use client';

import type { ReactNode } from 'react';
import { withStableKeys } from '@/lib/react-keys';
import {
  isTableDivider,
  isTableRow,
  renderInlineMarkdown,
  splitTableCells,
} from './markdown-inline';

/** Safe pure-React Markdown renderer for streaming chat responses (headings, lists, tables, code). */
export function MarkdownProse({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  const blockCounts = new Map<string, number>();
  const nextBlockKey = (prefix: string, content: string): string => {
    const base = `${prefix}:${content.slice(0, 48)}`;
    const count = blockCounts.get(base) ?? 0;
    blockCounts.set(base, count + 1);
    return count === 0 ? base : `${base}#${count}`;
  };
  let i = 0;

  const isTableStart = (idx: number): boolean =>
    isTableRow((lines[idx] ?? '').trim()) &&
    idx + 1 < lines.length &&
    isTableDivider(lines[idx + 1] ?? '');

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
      blocks.push(
        <pre key={nextBlockKey('code', codeText)} className="overflow-x-auto rounded-xl border border-border-subtle bg-surface-muted p-3 font-mono text-xs text-ink-primary">
          <code>{codeText}</code>
        </pre>,
      );
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const Tag = heading[1].length === 1 ? 'h3' : heading[1].length === 2 ? 'h4' : 'h5';
      blocks.push(
        <Tag key={nextBlockKey('h', heading[2])} className="pt-1 text-sm font-semibold text-ink-primary [text-wrap:balance]">
          {renderInlineMarkdown(heading[2])}
        </Tag>,
      );
      i += 1;
      continue;
    }

    if (isTableStart(i)) {
      const headers = withStableKeys(splitTableCells(trimmed), (h) => `th:${h}`);
      i += 2;
      const rawRows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i] ?? '')) {
        rawRows.push(splitTableCells(lines[i] ?? ''));
        i += 1;
      }
      const rows = withStableKeys(rawRows, (r) => r.join('|'));
      blocks.push(
        <div key={nextBlockKey('tbl', headers.map((h) => h.item).join('|'))} className="overflow-x-auto rounded-xl border border-border-subtle bg-surface-panel">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border-subtle bg-surface-muted/70 text-ink-secondary">
              <tr>
                {headers.map(({ item: h, key }) => (
                  <th key={key} className="px-3 py-2 font-semibold">{renderInlineMarkdown(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline tabular-nums">
              {rows.map(({ item: row, key: rowKey }) => (
                <tr key={rowKey}>
                  {withStableKeys(row, (c) => `td:${c}`).map(({ item: cell, key: cellKey }) => (
                    <td key={cellKey} className="px-3 py-2 text-ink-primary">{renderInlineMarkdown(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      const keyedItems = withStableKeys(items, (item) => `li:${item}`);
      blocks.push(
        <ul key={nextBlockKey('ul', items[0] ?? '')} className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-primary">
          {keyedItems.map(({ item, key }) => <li key={key}>{renderInlineMarkdown(item)}</li>)}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      const keyedItems = withStableKeys(items, (item) => `oli:${item}`);
      blocks.push(
        <ol key={nextBlockKey('ol', items[0] ?? '')} className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink-primary">
          {keyedItems.map(({ item, key }) => <li key={key}>{renderInlineMarkdown(item)}</li>)}
        </ol>,
      );
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const quoteText = quoteLines.join(' ');
      blocks.push(
        <blockquote key={nextBlockKey('bq', quoteText)} className="border-l-2 border-accent-border pl-3 text-xs leading-relaxed text-ink-secondary">
          {renderInlineMarkdown(quoteText)}
        </blockquote>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^(#{1,3}\s+|[-*]\s+|\d+\.\s+|```|>)/.test((lines[i] ?? '').trim()) &&
      !isTableStart(i)
    ) {
      paraLines.push(lines[i] ?? '');
      i += 1;
    }
    if (paraLines.length === 0) {
      paraLines.push(lines[i] ?? '');
      i += 1;
    }
    const paraText = paraLines.join('\n');
    blocks.push(
      <p key={nextBlockKey('p', paraText)} className="whitespace-pre-line text-sm leading-relaxed text-ink-primary">
        {renderInlineMarkdown(paraText)}
      </p>,
    );
  }

  return <div className="space-y-2.5">{blocks}</div>;
}
