'use client';

import { withStableKeys } from '@/lib/react-keys';

/** Renders inline bold (`**text**`) spans without HTML injection. */
export function InlineMarkdownText({ text }: { text: string }) {
  const parts = withStableKeys(text.split(/(\*\*[^*]+\*\*)/g), (part) => part);
  return (
    <>
      {parts.map(({ item: part, key }) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
          <strong key={key} className="font-semibold text-ink-primary">
            {part.slice(2, -2)}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}
