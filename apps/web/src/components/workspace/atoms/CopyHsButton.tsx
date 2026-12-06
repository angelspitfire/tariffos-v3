'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { formatHsCode } from '@tariffos/shared-types';
import { AlertCircle, Check, Copy } from 'lucide-react';

interface CopyHsButtonProps {
  hsCode: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CopyHsButtonProps['size']>, string> = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-sm',
  lg: 'px-3 py-1.5 text-lg',
};

const COPIED_RESET_MS = 1800;
const ERROR_RESET_MS = 2400;

export function CopyHsButton({ hsCode, size = 'md', className = '' }: CopyHsButtonProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const timerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const formattedCode = formatHsCode(hsCode);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const scheduleReset = (ms: number) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopyStatus('idle'), ms);
  };

  const handleCopy = async (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const attemptId = ++attemptRef.current;
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      setCopyStatus('error');
      scheduleReset(ERROR_RESET_MS);
      return;
    }
    try {
      await navigator.clipboard.writeText(formattedCode);
      if (attemptRef.current !== attemptId) return;
      setCopyStatus('copied');
      scheduleReset(COPIED_RESET_MS);
    } catch {
      if (attemptRef.current !== attemptId) return;
      setCopyStatus('error');
      scheduleReset(ERROR_RESET_MS);
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => void handleCopy(e)}
      aria-label={`Copiar código ${formattedCode}`}
      className={`tos-tactile group inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-muted font-mono font-semibold tracking-tight text-ink-primary tabular-nums hover:border-accent-border hover:bg-accent-soft hover:text-accent-ink focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${SIZE_CLASSES[size]} ${className}`}
    >
      <span translate="no" className="truncate">
        {formattedCode}
      </span>
      {copyStatus === 'copied' ? (
        <span className="tos-stamp inline-flex shrink-0 items-center gap-0.5 font-sans text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          Copiado
        </span>
      ) : copyStatus === 'error' ? (
        <span role="status" className="tos-stamp inline-flex shrink-0 items-center gap-0.5 font-sans text-[11px] font-medium text-[var(--color-error)]">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          No se pudo copiar
        </span>
      ) : (
        <Copy
          className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-colors group-hover:text-accent-ink"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
