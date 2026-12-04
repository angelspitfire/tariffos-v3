'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { A2UIDossierComponent } from '@tariffos/shared-types';
import { DossierComplianceSection } from './DossierComplianceSection';
import { MerceologicalSpecsCard, type TechnicalSpecItem } from './MerceologicalSpecsCard';
import { RgiDecisionDiagram } from './RgiDecisionDiagram';

export interface DossierTechnicalDetailsProps {
  dossier: A2UIDossierComponent;
  specs: readonly TechnicalSpecItem[];
  pendingQuestionsCount: number;
  defaultExpanded: boolean;
  onReevaluateSpecs?: (updatedSpecs: TechnicalSpecItem[]) => void;
  onOpenRgi?: () => void;
}

export function DossierTechnicalDetails({
  dossier,
  specs,
  pendingQuestionsCount,
  defaultExpanded,
  onReevaluateSpecs,
  onOpenRgi,
}: DossierTechnicalDetailsProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const infoFlags = (dossier.flags ?? []).filter((f) => f.type !== 'warn');
  const rejectedCount = dossier.rejectedAlternatives?.length ?? 0;
  const hasAnyContent =
    specs.length > 0 ||
    dossier.rgiSteps.length > 0 ||
    infoFlags.length > 0 ||
    rejectedCount > 0 ||
    dossier.legalNotes.length > 0;

  if (!hasAnyContent) return null;

  const summaryParts = [
    dossier.rgiSteps.length > 0 ? `${dossier.rgiSteps.length} RGI` : null,
    specs.length > 0 ? `${specs.length} specs` : null,
    rejectedCount > 0 ? `${rejectedCount} descartadas` : null,
    dossier.legalNotes.length > 0 ? `${dossier.legalNotes.length} notas` : null,
  ].filter(Boolean);

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          )}
          <span>Sustento técnico, RGI y notas legales</span>
          {summaryParts.length > 0 ? (
            <span className="font-mono text-[11px] text-ink-muted">
              ({summaryParts.join(' · ')})
            </span>
          ) : null}
        </button>

        {!expanded && onOpenRgi ? (
          <button
            type="button"
            onClick={onOpenRgi}
            className="cursor-pointer text-[11px] font-medium text-accent-ink hover:underline focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            Abrir RGI y Comparador
          </button>
        ) : null}
      </div>

      {expanded ? (
        <div className="divide-y divide-border-hairline border-t border-border-hairline">
          <MerceologicalSpecsCard specs={specs} hsCode={dossier.hsCode} onReevaluate={onReevaluateSpecs} embedded />
          <RgiDecisionDiagram
            hsCode={dossier.hsCode}
            confidencePct={dossier.confidencePct}
            rgiSteps={dossier.rgiSteps}
            rejectedAlternatives={dossier.rejectedAlternatives}
            flagsCount={dossier.flags?.length ?? 0}
            unresolvedCount={pendingQuestionsCount}
            onOpenRgi={onOpenRgi}
            embedded
          />
          {infoFlags.length > 0 || rejectedCount > 0 ? (
            <div className="px-5 py-4">
              <DossierComplianceSection
                flags={infoFlags}
                rejectedAlternatives={dossier.rejectedAlternatives}
                unresolved={[]}
                verifiedAgainstOfficial={dossier.verifiedAgainstOfficial}
                jurisdictionName={dossier.jurisdictionName}
                embedded
              />
            </div>
          ) : null}
          {dossier.legalNotes.length > 0 ? (
            <section className="px-5 py-4">
              <h3 className="text-xs font-semibold text-ink-secondary">Notas legales y sustento normativo</h3>
              <ul className="mt-2 max-w-[72ch] list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-secondary">
                {dossier.legalNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
