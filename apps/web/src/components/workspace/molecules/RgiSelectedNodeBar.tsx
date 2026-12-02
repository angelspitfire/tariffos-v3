'use client';

import type { A2UIComparisonCandidate } from '@tariffos/shared-types';
import type { SvgBranchNodeBox, SvgStepNodeBox, SvgTerminalNodeBox } from '@/lib/workspace/rgi-diagram-layout';

export type SelectedRgiGraphNode = SvgStepNodeBox | SvgTerminalNodeBox | SvgBranchNodeBox;

export interface RgiSelectedNodeBarProps {
  node: SelectedRgiGraphNode | null;
  flagsCount: number;
  unresolvedCount: number;
  onAdoptCandidate?: (candidate: A2UIComparisonCandidate) => void;
}

function SelectedStepNotice({ step }: { step: SvgStepNodeBox['step'] }) {
  return (
    <div className="mt-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/[0.06] px-3 py-2 text-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
          {step.rule}
        </span>
        {step.note ? <span className="font-mono text-[10px] text-ink-muted">{step.note}</span> : null}
      </div>
      <p className="mt-0.5 leading-snug text-ink-secondary">{step.application}</p>
      {step.conclusion ? <p className="mt-0.5 font-medium text-ink-primary">{step.conclusion}</p> : null}
    </div>
  );
}

function SelectedBranchNotice({
  branch,
  onAdoptCandidate,
}: {
  branch: SvgBranchNodeBox['branch'];
  onAdoptCandidate?: (candidate: A2UIComparisonCandidate) => void;
}) {
  const adoptCandidate = branch.candidate;
  return (
    <div className="mt-2.5 flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/70 px-3 py-2 text-xs">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span translate="no" className="font-mono font-semibold text-ink-primary">{branch.hsCode}</span>
          <span className="font-mono text-[10px] text-ink-muted">{branch.rule}</span>
          {branch.probabilityPct !== undefined ? (
            <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-200">
              {branch.probabilityPct}%
            </span>
          ) : null}
        </div>
        {branch.title ? <p className="font-medium text-ink-primary">{branch.title}</p> : null}
        <p className="leading-snug text-ink-secondary">{branch.reason}</p>
      </div>
      {adoptCandidate && onAdoptCandidate ? (
        <button
          type="button"
          onClick={() => onAdoptCandidate(adoptCandidate)}
          className="shrink-0 cursor-pointer rounded-md border border-border-strong bg-surface-panel px-2.5 py-1 text-[11px] font-semibold text-ink-primary transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          Adoptar {branch.hsCode}
        </button>
      ) : null}
    </div>
  );
}

/** Compact 1-strip inspector below the RGI SVG graph showing the selected node's legal rationale. */
export function RgiSelectedNodeBar({
  node,
  flagsCount,
  unresolvedCount,
  onAdoptCandidate,
}: RgiSelectedNodeBarProps) {
  if (!node) return null;
  if (node.kind === 'step') return <SelectedStepNotice step={node.step} />;
  if (node.kind === 'branch') return <SelectedBranchNotice branch={node.branch} onAdoptCandidate={onAdoptCandidate} />;

  const showFlags = flagsCount > 0 || unresolvedCount > 0;
  return (
    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/[0.08] px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span translate="no" className="font-mono font-bold text-emerald-900 dark:text-emerald-100">
          {node.winningCode}
        </span>
        <span className="text-[11px] text-emerald-800 dark:text-emerald-200">
          Ruta óptima por RGI 1 → 6 · Haz clic en cualquier nodo del diagrama para inspeccionarlo
        </span>
      </div>
      {showFlags ? (
        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-900 tabular-nums dark:text-amber-200">
          {flagsCount} alertas · {unresolvedCount} pend.
        </span>
      ) : null}
    </div>
  );
}
