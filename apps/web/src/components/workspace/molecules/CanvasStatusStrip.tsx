'use client';

import { AlertTriangle, BadgeCheck, FileCheck2, Percent, ScrollText, ShieldCheck } from 'lucide-react';
import type {
  A2UIBatchManifestComponent,
  A2UICalculatorComponent,
  A2UIDossierComponent,
  CanvasTabType,
} from '@tariffos/shared-types';

export interface CanvasStatusStripProps {
  dossier?: A2UIDossierComponent;
  calculator?: A2UICalculatorComponent;
  batch?: A2UIBatchManifestComponent;
  onSelectTab: (tab: CanvasTabType) => void;
}

const AMBER_TONE =
  'border-amber-200 bg-amber-50/90 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200';
const EMERALD_TONE =
  'border-emerald-200 bg-emerald-50/85 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200';
const NEUTRAL_TONE = 'border-border-subtle bg-surface-panel text-ink-primary';

function buildStatusStripState(
  dossier?: A2UIDossierComponent,
  calculator?: A2UICalculatorComponent,
  batch?: A2UIBatchManifestComponent,
) {
  const permitsCount = dossier?.permits.length ?? 0;
  const hasControlFlags = Boolean(dossier?.flags?.some((f) => f.type === 'warn'));
  const batchNeedsReview = batch ? batch.items.some((i) => i.status === 'needs_review') : false;
  const isControlled = permitsCount > 0 || hasControlFlags || batchNeedsReview;
  const adValorem = calculator?.adValoremPercent ?? null;
  const isExempt = adValorem === 0 || Boolean(calculator?.exemptionAvailable);

  return {
    controlTone: isControlled ? AMBER_TONE : EMERALD_TONE,
    controlLabel: isControlled ? 'Sujeta a control' : 'Libre importación',
    isControlled,
    permitTab: (dossier ? 'dossier' : 'batch_manifest') as CanvasTabType,
    permitTone: permitsCount > 0 ? AMBER_TONE : EMERALD_TONE,
    permitLabel: permitsCount > 0 ? `Requiere permiso (${permitsCount})` : 'Sin licencia previa',
    hasPermits: permitsCount > 0,
    adValorem,
    isExempt,
    dutyTone: isExempt ? EMERALD_TONE : NEUTRAL_TONE,
    dutyLabel: adValorem === 0 ? 'Exenta de aranceles (0%)' : `Gravada (${adValorem}% Ad Valorem)`,
  };
}

export function CanvasStatusStrip({
  dossier,
  calculator,
  batch,
  onSelectTab,
}: CanvasStatusStripProps) {
  if (!dossier && !calculator && !batch) return null;
  const s = buildStatusStripState(dossier, calculator, batch);

  return (
    <section
      aria-label="Estado aduanero del expediente"
      className="no-print flex flex-wrap items-center gap-1.5 border-b border-border-subtle bg-surface-muted/45 px-4 py-2"
    >
      <button
        type="button"
        onClick={() => onSelectTab('regulatory_diff')}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${s.controlTone}`}
      >
        {s.isControlled ? <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" /> : <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />}
        <span>{s.controlLabel}</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab(s.permitTab)}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${s.permitTone}`}
      >
        {s.hasPermits ? <ScrollText className="h-3 w-3 shrink-0" aria-hidden="true" /> : <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden="true" />}
        <span>{s.permitLabel}</span>
      </button>

      {s.adValorem !== null ? (
        <button
          type="button"
          onClick={() => onSelectTab('calculator')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${s.dutyTone}`}
        >
          {s.isExempt ? <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" /> : <Percent className="h-3 w-3 shrink-0 text-ink-muted" aria-hidden="true" />}
          <span>{s.dutyLabel}</span>
        </button>
      ) : null}
    </section>
  );
}
