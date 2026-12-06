'use client';

import { SCANNER_FINDING_LABELS, type ScannerFindingCode } from '@/lib/scanner';

const FINDING_STYLES: Record<ScannerFindingCode, string> = {
  MISSING_HS_CODE: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  INVALID_HS_FORMAT: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  MISSING_ORIGIN: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300',
  MISSING_COST_OR_VALUE: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
};

export function ScannerFindingBadge({ code }: { code: ScannerFindingCode }) {
  return (
    <span
      title={code}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${FINDING_STYLES[code]}`}
    >
      {SCANNER_FINDING_LABELS[code]}
    </span>
  );
}
