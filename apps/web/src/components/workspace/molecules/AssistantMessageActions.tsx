'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';

export interface AssistantMessageActionsProps {
  text: string;
  onRetry?: () => void;
}

const ICON_BTN =
  'inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

/** Discrete Copy & Retry controls aligned with ContextSourcePills on settled assistant turns. */
export function AssistantMessageActions({ text, onRetry }: AssistantMessageActionsProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const hasText = text.trim().length > 0;
  if (!hasText && !onRetry) return null;

  const handleCopy = async () => {
    if (!hasText || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
  };

  return (
    <div className="inline-flex items-center gap-0.5" role="group" aria-label="Acciones del mensaje">
      {hasText ? (
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={copied ? 'Respuesta copiada' : 'Copiar respuesta'}
          title={copied ? 'Copiado' : 'Copiar respuesta'}
          className={ICON_BTN}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      ) : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          aria-label="Reintentar respuesta"
          title="Reintentar respuesta"
          className={ICON_BTN}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
