'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import type { A2UIBatchItem, A2UIComparisonCandidate } from '@tariffos/shared-types';
import { withStableKeys } from '@/lib/react-keys';
import { ConfidenceBadge } from '../atoms/ConfidenceBadge';
import { RgiDecisionDiagram } from './RgiDecisionDiagram';

interface BatchItemAlternativesPanelProps {
  item: A2UIBatchItem;
  currentHsCode: string;
  onApplyHsCode: (hsCode: string) => void;
  defaultExpanded?: boolean;
}

const DEFAULT_VISIBLE_ALTERNATIVES = 3;

function ApplyCodeButton({
  hsCode,
  isSelected,
  onApply,
}: {
  hsCode: string;
  isSelected: boolean;
  onApply: (code: string) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={() => onApply(hsCode)}
      className={`shrink-0 cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
        isSelected
          ? 'border-accent-border bg-accent-soft text-accent-ink'
          : 'border-border-subtle bg-surface-panel text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
      }`}
    >
      {isSelected ? 'En uso' : `Aplicar ${hsCode}`}
    </button>
  );
}

function AlternativesListSection({
  altCandidates,
  visibleRejected,
  totalCount,
  currentHsCode,
  showAllRejected,
  hiddenRejectedCount,
  hasMoreRejected,
  onApplyHsCode,
  onToggleShowAll,
}: {
  altCandidates: NonNullable<A2UIBatchItem['candidates']>;
  visibleRejected: NonNullable<A2UIBatchItem['rejectedAlternatives']>;
  totalCount: number;
  currentHsCode: string;
  showAllRejected: boolean;
  hiddenRejectedCount: number;
  hasMoreRejected: boolean;
  onApplyHsCode: (code: string) => void;
  onToggleShowAll: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-medium text-ink-muted">
        Códigos alternos y descartados ({totalCount})
      </div>
      <div className="grid grid-cols-1 gap-1.5">
        {withStableKeys(altCandidates, (alt) => `cand-${alt.hsCode}-${alt.title}`).map(({ item: alt, key }) => (
          <div key={key} className="flex items-start justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/60 px-2.5 py-2 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-semibold text-ink-primary">{alt.hsCode}</span>
                <ConfidenceBadge label={alt.confidenceLevel} pct={alt.confidencePct} />
              </div>
              <p className="text-[11px] font-medium text-ink-secondary">{alt.title}</p>
              <p className="text-[11px] text-ink-muted">{alt.whyNot}</p>
            </div>
            <ApplyCodeButton hsCode={alt.hsCode} isSelected={currentHsCode === alt.hsCode} onApply={onApplyHsCode} />
          </div>
        ))}
        {withStableKeys(visibleRejected, (rej) => `rej-${rej.hsCode}-${rej.rule ?? ''}`).map(({ item: rej, key }) => (
          <div key={key} className="flex items-start justify-between gap-2 rounded-lg border border-border-hairline bg-surface-muted/40 px-2.5 py-1.5 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-semibold text-ink-primary">{rej.hsCode}</span>
                {rej.rule ? <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">{rej.rule}</span> : null}
              </div>
              <p className="text-[11px] text-ink-muted">{rej.reason}</p>
            </div>
            <ApplyCodeButton hsCode={rej.hsCode} isSelected={currentHsCode === rej.hsCode} onApply={onApplyHsCode} />
          </div>
        ))}
      </div>
      {hasMoreRejected ? (
        <button
          type="button"
          onClick={onToggleShowAll}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-accent-ink transition-colors hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          {showAllRejected ? (
            <><ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />Ocultar descartados adicionales</>
          ) : (
            <><ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />Ver {hiddenRejectedCount} descartados más</>
          )}
        </button>
      ) : null}
    </div>
  );
}

export function BatchItemAlternativesPanel({
  item,
  currentHsCode,
  onApplyHsCode,
  defaultExpanded = true,
}: BatchItemAlternativesPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showAllRejected, setShowAllRejected] = useState(false);
  const altCandidates = (item.candidates ?? []).filter((c) => !c.recommended);
  const candidateCodes = new Set(altCandidates.map((c) => c.hsCode));
  const extraRejected = (item.rejectedAlternatives ?? []).filter((r) => !candidateCodes.has(r.hsCode));
  const rgiSteps = item.rgiPath ?? [];

  if (altCandidates.length === 0 && extraRejected.length === 0 && rgiSteps.length === 0) return null;

  const totalAlternatives = altCandidates.length + extraRejected.length;
  const mappedCandidates: A2UIComparisonCandidate[] = altCandidates.map((c) => ({
    hsCode: c.hsCode, title: c.title, adValoremPercent: c.adValoremPercent, vatPercent: c.vatPercent,
    legalRegime: c.legalRegime, rgiRationale: c.whyNot, confidencePct: c.confidencePct,
    pros: c.whyApply, cons: c.whyNot, recommended: false,
  }));
  const remainingSlots = Math.max(0, DEFAULT_VISIBLE_ALTERNATIVES - altCandidates.length);
  const visibleRejected = showAllRejected ? extraRejected : extraRejected.slice(0, remainingSlots);
  const hiddenRejectedCount = Math.max(0, extraRejected.length - visibleRejected.length);
  const hasMoreRejected = hiddenRejectedCount > 0 || (showAllRejected && extraRejected.length > remainingSlots);

  return (
    <div className="space-y-2.5 border-t border-border-hairline pt-2.5">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <span>
          Códigos alternos y análisis RGI{totalAlternatives > 0 ? ` (${totalAlternatives})` : ''}
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {expanded ? (
        <div className="space-y-3">
          {rgiSteps.length > 0 ? (
            <RgiDecisionDiagram
              variant="compact"
              hsCode={currentHsCode}
              confidencePct={item.confidencePct}
              rgiSteps={rgiSteps}
              candidates={mappedCandidates}
              rejectedAlternatives={extraRejected}
            />
          ) : null}
          {totalAlternatives > 0 ? (
            <AlternativesListSection
              altCandidates={altCandidates}
              visibleRejected={visibleRejected}
              totalCount={totalAlternatives}
              currentHsCode={currentHsCode}
              showAllRejected={showAllRejected}
              hiddenRejectedCount={hiddenRejectedCount}
              hasMoreRejected={hasMoreRejected}
              onApplyHsCode={onApplyHsCode}
              onToggleShowAll={() => setShowAllRejected((prev) => !prev)}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
