'use client';

import { XCircle } from 'lucide-react';
import type { A2UIComparisonCandidate } from '@tariffos/shared-types';
import type { RgiDivergingBranch } from '@/lib/workspace/rgi-diagram-model';

export interface RgiDivergingBranchNodeProps {
  branch: RgiDivergingBranch;
  isDetailed: boolean;
  onAdoptCandidate?: (candidate: A2UIComparisonCandidate) => void;
}

/** Muted dashed branch diverging off the illuminated primary RGI decision spine. */
export function RgiDivergingBranchNode({
  branch,
  isDetailed,
  onAdoptCandidate,
}: RgiDivergingBranchNodeProps) {
  return (
    <div className="relative flex items-start gap-2">
      <span
        className="mt-2.5 h-3 w-4 shrink-0 rounded-bl-md border-b-2 border-l-2 border-dashed border-border-strong/65"
        aria-hidden="true"
      />
      <div
        data-winning-path="false"
        className="min-w-0 flex-1 rounded-lg border border-dashed border-border-subtle bg-surface-muted/50 px-2.5 py-1.5 text-[11px] opacity-85"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-ink-secondary">
            <XCircle className="h-3 w-3 shrink-0 text-ink-muted" aria-hidden="true" />
            <span translate="no">{branch.hsCode}</span>
          </span>
          <div className="flex items-center gap-1.5">
            {branch.probabilityPct !== undefined ? (
              <span className="rounded-full bg-surface-panel px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted tabular-nums">
                {branch.probabilityPct}%
              </span>
            ) : null}
            <span className="text-[10px] text-ink-muted">{branch.rule}</span>
          </div>
        </div>
        <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{branch.reason}</p>
        {isDetailed && branch.candidate && onAdoptCandidate ? (
          <button
            type="button"
            onClick={() => onAdoptCandidate(branch.candidate!)}
            className="mt-1.5 cursor-pointer rounded-md border border-border-strong bg-surface-panel px-2 py-0.5 text-[10px] font-semibold text-ink-primary transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            Adoptar {branch.hsCode}
          </button>
        ) : null}
      </div>
    </div>
  );
}
