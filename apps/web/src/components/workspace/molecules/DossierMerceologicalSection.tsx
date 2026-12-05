'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import type { A2UIDossierComponent } from '@tariffos/shared-types';
import { buildDefaultMerceologicalSheet } from '@/lib/workspace/merceological-helpers';
import { MerceologicalSheetCard } from './MerceologicalSheetCard';
import type { TechnicalSpecItem } from './MerceologicalSpecsCard';

export interface DossierMerceologicalSectionProps {
  dossier: A2UIDossierComponent;
  onReevaluateSpecs?: (updatedSpecs: TechnicalSpecItem[]) => void;
}

export function DossierMerceologicalSection({
  dossier,
  onReevaluateSpecs,
}: DossierMerceologicalSectionProps) {
  const [expanded, setExpanded] = useState(false);

  const sheet =
    dossier.merceologicalSheet ??
    buildDefaultMerceologicalSheet(dossier.commercialDescription ?? dossier.officialDescription);
  const filledCount = sheet.attributes.filter((attr) => attr.value.trim().length > 0).length;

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
          <ClipboardList className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          <span>Ficha merceológica y análisis morfológico</span>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            ({filledCount}/{sheet.attributes.length} atributos)
          </span>
        </button>
      </div>

      {expanded ? (
        <div className="border-t border-border-hairline px-5 py-4">
          {onReevaluateSpecs ? (
            <MerceologicalSheetCard
              component={{
                type: 'merceological_sheet',
                id: `dossier-sheet-${dossier.id}`,
                mode: 'hitl_validation',
                title: 'Ficha Merceológica (7 atributos)',
                sheet,
              }}
              onSubmit={(updatedSheet) => {
                const specs: TechnicalSpecItem[] = updatedSheet.attributes
                  .filter((attr) => attr.value.trim().length > 0)
                  .map((attr) => ({ key: attr.label, value: attr.value.trim() }));
                onReevaluateSpecs(specs);
                setExpanded(false);
              }}
            />
          ) : (
            <dl className="grid gap-2.5 sm:grid-cols-2">
              {sheet.attributes.map((attr) => (
                <div key={attr.key} className="rounded-lg border border-border-hairline bg-surface-subtle/60 px-3 py-2 text-xs">
                  <dt className="text-[11px] font-medium text-ink-muted">{attr.label}</dt>
                  <dd className="mt-0.5 font-medium text-ink-primary">
                    {attr.value.trim() || <span className="text-ink-subtle">Sin especificar</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ) : null}
    </section>
  );
}
