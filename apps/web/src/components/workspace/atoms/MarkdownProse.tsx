'use client';

import { parseMarkdownBlocks, type MarkdownBlock } from './markdown-blocks';
import { renderInlineMarkdown } from './markdown-inline';

function MarkdownBlockItem({ block }: { block: MarkdownBlock }) {
  switch (block.kind) {
    case 'code':
      return (
        <pre className="overflow-x-auto rounded-xl border border-border-subtle bg-surface-muted p-3 font-mono text-xs text-ink-primary">
          <code>{block.codeText}</code>
        </pre>
      );
    case 'heading': {
      const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
      return (
        <Tag className="pt-1 text-sm font-semibold text-ink-primary [text-wrap:balance]">
          {renderInlineMarkdown(block.text)}
        </Tag>
      );
    }
    case 'table':
      return (
        <div className="overflow-x-auto rounded-xl border border-border-subtle bg-surface-panel">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border-subtle bg-surface-muted/70 text-ink-secondary">
              <tr>
                {block.headers.map(({ item: h, key }) => (
                  <th key={key} className="px-3 py-2 font-semibold">{renderInlineMarkdown(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline tabular-nums">
              {block.rows.map((row) => (
                <tr key={row.key}>
                  {row.cells.map(({ item: cell, key }) => (
                    <td key={key} className="px-3 py-2 text-ink-primary">{renderInlineMarkdown(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      const listCls = block.ordered ? 'list-decimal' : 'list-disc';
      return (
        <ListTag className={`${listCls} space-y-1 pl-5 text-sm leading-relaxed text-ink-primary`}>
          {block.items.map(({ item, key }) => <li key={key}>{renderInlineMarkdown(item)}</li>)}
        </ListTag>
      );
    }
    case 'blockquote':
      return (
        <blockquote className="border-l-2 border-accent-border pl-3 text-xs leading-relaxed text-ink-secondary">
          {renderInlineMarkdown(block.text)}
        </blockquote>
      );
    case 'paragraph':
      return (
        <p className="whitespace-pre-line text-sm leading-relaxed text-ink-primary">
          {renderInlineMarkdown(block.text)}
        </p>
      );
  }
}

/** Safe pure-React Markdown renderer for streaming chat responses (headings, lists, tables, code). */
export function MarkdownProse({ text }: { text: string }) {
  const blocks = parseMarkdownBlocks(text);
  return (
    <div className="space-y-2.5">
      {blocks.map((block) => (
        <MarkdownBlockItem key={block.key} block={block} />
      ))}
    </div>
  );
}
