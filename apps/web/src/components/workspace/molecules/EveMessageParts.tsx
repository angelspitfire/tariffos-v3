'use client';

import { MessagePrimitive } from '@assistant-ui/react';
import { AlertCircle, FileText, RotateCcw } from 'lucide-react';

export function EveUserBubble({
  displayText,
  attachmentNames,
  authorName,
  timestamp,
  dateTime,
}: {
  displayText: string;
  attachmentNames: readonly string[];
  authorName?: string;
  timestamp: string;
  dateTime?: string;
}) {
  return (
    <MessagePrimitive.Root className="tos-msg-in mx-auto flex w-full max-w-2xl justify-end">
      <div className="max-w-[85%] space-y-2 rounded-[22px] rounded-br-md bg-surface-inverted px-4 py-3 text-ink-on-inverted shadow-sm dark:border dark:border-border-subtle">
        {authorName ? (
          <div className="text-[10px] font-semibold tracking-wide text-ink-on-inverted/75">{authorName}</div>
        ) : null}
        {displayText ? <p className="whitespace-pre-wrap text-xs leading-relaxed sm:text-sm">{displayText}</p> : null}
        {attachmentNames.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {attachmentNames.map((name) => (
              <span key={name} className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[11px]">
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="max-w-[200px] truncate">{name}</span>
              </span>
            ))}
          </div>
        ) : null}
        {timestamp ? (
          <time dateTime={dateTime} suppressHydrationWarning className="block text-right font-mono text-[10px] text-ink-on-inverted/85 tabular-nums">
            {timestamp}
          </time>
        ) : null}
      </div>
    </MessagePrimitive.Root>
  );
}

export function TurnErrorBanner({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="inline-flex flex-wrap items-center gap-2 rounded-field border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-3 py-2 text-xs text-[var(--color-error)]">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{error}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-error-border)] bg-surface-panel px-2.5 py-0.5 text-[11px] font-medium text-ink-primary transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reintentar
        </button>
      ) : null}
    </div>
  );
}
