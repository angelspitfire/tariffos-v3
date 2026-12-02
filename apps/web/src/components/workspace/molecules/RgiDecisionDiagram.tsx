'use client';

import { CheckCircle2, GitBranch, Sparkles } from 'lucide-react';
import type {
  A2UIComparisonCandidate,
  A2UIRejectedAlternative,
  A2UIRgiPathStep,
} from '@tariffos/shared-types';
import { buildRgiDiagramModel } from '@/lib/workspace/rgi-diagram-model';
import { RgiDivergingBranchNode } from './RgiDivergingBranchNode';

export interface RgiDecisionDiagramProps {
  hsCode: string;
  confidencePct?: number;
  rgiSteps: readonly A2UIRgiPathStep[];
  candidates?: readonly A2UIComparisonCandidate[];
  rejectedAlternatives?: readonly A2UIRejectedAlternative[];
  flagsCount?: number;
  unresolvedCount?: number;
  variant?: 'compact' | 'detailed';
  onOpenRgi?: () => void;
  onAdoptCandidate?: (candidate: A2UIComparisonCandidate) => void;
  embedded?: boolean;
}

const MAX_COMPACT_STEPS = 4;
const MAX_COMPACT_BRANCHES = 2;

export function RgiDecisionDiagram({
  hsCode,
  confidencePct,
  rgiSteps,
  candidates,
  rejectedAlternatives,
  flagsCount = 0,
  unresolvedCount = 0,
  variant = 'compact',
  onOpenRgi,
  onAdoptCandidate,
  embedded = false,
}: RgiDecisionDiagramProps) {
  if (rgiSteps.length === 0) return null;

  const isDetailed = variant === 'detailed';
  const model = buildRgiDiagramModel({
    hsCode,
    confidencePct,
    rgiSteps: isDetailed ? rgiSteps : rgiSteps.slice(0, MAX_COMPACT_STEPS),
    candidates,
    rejectedAlternatives,
  });
  const showFlagsNode = flagsCount > 0 || unresolvedCount > 0;
  const probPct = model.winningProbabilityPct;

  return (
    <section
      className={
        embedded
          ? 'px-5 py-4'
          : 'rounded-xl border border-border-subtle bg-surface-panel p-4 shadow-xs'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
            <GitBranch className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {isDetailed ? 'Recorrido RGI (1 → 6)' : 'Diagrama de decisión RGI'}
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)]" aria-hidden="true" />
            Ruta óptima iluminada
          </span>
        </div>
        {onOpenRgi ? (
          <button
            type="button"
            onClick={onOpenRgi}
            className="no-print cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-accent-ink transition-colors hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            Ver comparador completo
          </button>
        ) : null}
      </div>

      <div
        role="img"
        aria-label={`Diagrama de decisión RGI de ${hsCode}`}
        className="mt-3.5 space-y-0"
      >
        {model.steps.map((step) => {
          const branches = isDetailed
            ? step.divergingBranches
            : step.divergingBranches.slice(0, MAX_COMPACT_BRANCHES);
          return (
            <div key={`${step.rule}-${step.index}`} className="relative flex gap-3 pb-3">
              <div className="flex flex-col items-center">
                <div
                  className="z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 font-mono text-[11px] font-bold text-white ring-4 ring-emerald-500/15 shadow-[0_0_12px_rgba(16,185,129,0.5)] dark:bg-emerald-500 dark:text-emerald-950"
                  aria-hidden="true"
                >
                  {step.index + 1}
                </div>
                <div
                  className="mt-1 w-0.5 flex-1 rounded-full bg-gradient-to-b from-emerald-500 via-emerald-500/75 to-emerald-500/50 shadow-[0_0_8px_rgba(16,185,129,0.45)]"
                  aria-hidden="true"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div
                  data-winning-path="true"
                  className="rounded-lg border border-emerald-500/45 bg-emerald-500/[0.06] px-3 py-2 shadow-[0_0_18px_-8px_rgba(16,185,129,0.35)] dark:border-emerald-400/45 dark:bg-emerald-500/[0.09]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                      {step.rule}
                    </span>
                    {step.note ? (
                      <span className="font-mono text-[10px] text-ink-muted">{step.note}</span>
                    ) : null}
                  </div>
                  {isDetailed ? (
                    <div className="mt-1 space-y-1 text-xs">
                      <p className="text-ink-secondary">{step.application}</p>
                      {step.conclusion ? (
                        <p className="font-medium text-ink-primary">{step.conclusion}</p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="mt-0.5 text-xs leading-snug text-ink-secondary">
                      {step.conclusion ?? step.application}
                    </div>
                  )}
                </div>

                {branches.length > 0 ? (
                  <div className="space-y-1.5 pl-3">
                    {branches.map((branch) => (
                      <RgiDivergingBranchNode
                        key={branch.hsCode}
                        branch={branch}
                        isDetailed={isDetailed}
                        onAdoptCandidate={onAdoptCandidate}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}

        <div className="relative flex items-start gap-3">
          <div
            className="z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white ring-4 ring-emerald-500/20 shadow-[0_0_16px_rgba(16,185,129,0.65)] dark:bg-emerald-400 dark:text-emerald-950"
            aria-hidden="true"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
          </div>

          <div className="flex min-w-0 flex-1 flex-wrap items-stretch gap-2">
            <div
              data-winning-path="true"
              className="min-w-0 flex-1 basis-48 rounded-lg border-2 border-emerald-500/75 bg-emerald-500/12 px-3.5 py-2.5 ring-1 ring-emerald-500/25 shadow-[0_0_24px_-6px_rgba(16,185,129,0.45)] dark:border-emerald-400/75"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  translate="no"
                  className="font-mono text-sm font-bold tracking-tight text-emerald-900 dark:text-emerald-100"
                >
                  {model.winningCode}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 tabular-nums dark:bg-emerald-400/20 dark:text-emerald-200">
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                  {probPct !== undefined ? `Mayor probabilidad · ${probPct}%` : 'Mayor probabilidad'}
                </span>
              </div>
              {probPct !== undefined ? (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-950/10 dark:bg-emerald-100/10">
                  <div
                    className="h-full rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)] transition-all"
                    style={{ width: `${Math.max(8, Math.min(100, probPct))}%` }}
                  />
                </div>
              ) : null}
            </div>

            {showFlagsNode ? (
              <div className="flex min-w-0 flex-1 basis-36 flex-col justify-center rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2">
                <div className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  Flags y Alcance
                </div>
                <div className="mt-0.5 text-[11px] text-amber-800 tabular-nums dark:text-amber-300">
                  {flagsCount} alertas, {unresolvedCount} pend.
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
