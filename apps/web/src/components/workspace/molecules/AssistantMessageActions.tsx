'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, RotateCcw } from 'lucide-react';

export interface AssistantMessageActionsProps {
  text: string;
  onRetry?: () => void;
}

const ICON_BTN =
  'tos-tactile inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-ink-subtle hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

const COPY_SUCCESS_RESET_MS = 1800;
const COPY_ERROR_RESET_MS = 2400;

/** Discrete Copy & Retry controls aligned with ContextSourcePills on settled assistant turns. */
export function AssistantMessageActions({ text, onRetry }: AssistantMessageActionsProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const hasText = text.trim().length > 0;
  if (!hasText && !onRetry) return null;

  const scheduleReset = (ms: number) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopyStatus('idle'), ms);
  };

  const handleCopy = async () => {
    if (!hasText) return;
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      setCopyStatus('error');
      scheduleReset(COPY_ERROR_RESET_MS);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('copied');
      scheduleReset(COPY_SUCCESS_RESET_MS);
    } catch {
      setCopyStatus('error');
      scheduleReset(COPY_ERROR_RESET_MS);
    }
  };

  const copyLabel =
    copyStatus === 'copied'
      ? 'Respuesta copiada'
      : copyStatus === 'error'
        ? 'No se pudo copiar la respuesta'
        : 'Copiar respuesta';

  return (
    <div className="inline-flex items-center gap-0.5" role="group" aria-label="Acciones del mensaje">
      {hasText ? (
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={copyLabel}
          title={copyStatus === 'copied' ? 'Copiado' : copyLabel}
          className={ICON_BTN}
        >
          {copyStatus === 'copied' ? (
            <Check className="tos-stamp h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
          ) : copyStatus === 'error' ? (
            <AlertCircle className="h-3.5 w-3.5 text-[var(--color-error)]" aria-hidden="true" />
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
      {copyStatus === 'error' ? (
        <span role="status" className="ml-1 text-[11px] font-medium text-[var(--color-error)]">
          No se pudo copiar
        </span>
      ) : null}
    </div>
  );
}
