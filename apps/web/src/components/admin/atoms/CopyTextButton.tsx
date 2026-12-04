'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export interface CopyTextButtonProps {
  value: string;
  label?: string;
}

export function CopyTextButton({ value, label = 'Copiar' }: CopyTextButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={`${label}: ${value}`}
      title={copied ? 'Copiado' : label}
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-ink-muted hover:bg-surface-hover hover:text-ink-primary transition-colors cursor-pointer"
    >
      {copied ? (
        <>
          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          <span className="text-emerald-600 dark:text-emerald-400">Copiado</span>
        </>
      ) : (
        <Copy className="w-3 h-3" />
      )}
    </button>
  );
}
