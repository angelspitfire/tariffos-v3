'use client';

import { Check } from 'lucide-react';
import { formatSealDate } from '@/lib/workspace/seal-format';

export interface SealStampProps {
  hsCode: string;
  approvedAt?: string;
  approvedBy?: string;
  brokerLicense?: string;
  jurisdictionLabel?: string;
  variant?: 'full' | 'mini';
  animate?: boolean;
  className?: string;
}

/**
 * Clean certification badge shown wherever a customs ruling has been approved
 * and sealed by an authorized broker. Follows the landing's single-accent style.
 */
export function SealStamp({
  hsCode,
  approvedAt,
  approvedBy,
  brokerLicense,
  jurisdictionLabel = 'SENIAT',
  variant = 'full',
  animate = false,
  className = '',
}: SealStampProps) {
  if (variant === 'mini') {
    return (
      <span
        aria-label="Sellado"
        title="Sellado"
        className={`inline-flex items-center gap-1 rounded-full border border-seal-ink-border bg-seal-ink-soft px-2 py-0.5 text-[11px] font-medium text-seal-ink ${className}`}
      >
        <Check className="h-3 w-3" aria-hidden="true" />
        Sellado
      </span>
    );
  }

  const date = formatSealDate(approvedAt);
  const metaParts = [date, approvedBy?.trim(), brokerLicense?.trim() ? `Lic. ${brokerLicense.trim()}` : ''].filter(
    Boolean,
  );

  return (
    <div
      role="img"
      aria-label={`Dictamen sellado por ${approvedBy ?? 'agente'} el ${date}`}
      className={`inline-flex items-center gap-2.5 rounded-card border border-border-subtle bg-surface-panel px-3 py-2 shadow-xs ${animate ? 'tos-stamp' : ''} ${className}`}
    >
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-brand text-white">
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-semibold leading-tight text-ink-primary">Sellado · {jurisdictionLabel}</span>
        <span className="font-mono text-sm font-semibold leading-tight text-seal-ink tabular-nums" translate="no">
          {hsCode}
        </span>
        <span className="text-[11px] leading-tight text-ink-muted">{metaParts.join(' · ')}</span>
      </span>
    </div>
  );
}
