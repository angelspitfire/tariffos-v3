'use client';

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
 * Physical rubber-stamp visual identity ("El Sello") used wherever a technical
 * customs ruling has been approved and sealed by an authorized broker.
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
        className={`inline-flex -rotate-1 items-center gap-1 rounded-sm border border-seal-ink-border bg-seal-ink-soft px-1.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-seal-ink ${className}`}
      >
        SELLADO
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
      className={`inline-flex -rotate-2 flex-col gap-0.5 rounded-md border-2 border-double border-seal-ink bg-seal-ink-soft px-3 py-2 text-seal-ink mix-blend-multiply dark:mix-blend-normal ${animate ? 'tos-stamp' : ''} ${className}`}
    >
      <span className="text-[11px] font-bold leading-tight tracking-[0.12em]">
        SELLADO · {jurisdictionLabel}
      </span>
      <span className="font-mono text-sm font-semibold leading-tight tabular-nums" translate="no">
        {hsCode}
      </span>
      <span className="text-[11px] leading-tight opacity-90">{metaParts.join(' · ')}</span>
    </div>
  );
}
