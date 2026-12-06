'use client';

import { useState } from 'react';
import type { A2UIVerdictComponent } from '@tariffos/shared-types';
import { withStableKeys } from '@/lib/react-keys';
import type { DossierSealState } from '@/lib/workspace/seal-state';
import { ConfidenceBadge } from '../atoms/ConfidenceBadge';
import { CopyHsButton } from '../atoms/CopyHsButton';
import { SealProposalBar } from './SealProposalBar';
import { VerdictExecutiveSummary } from './VerdictExecutiveSummary';

interface VerdictCardProps {
  verdict: A2UIVerdictComponent;
  sealState?: DossierSealState;
  canSeal?: boolean;
  canvasOpen?: boolean;
  isPreliminary?: boolean;
  hasLegalNotice?: boolean;
  clientRef?: string | null;
  onChangeClientRef?: (nextValue: string | null) => void;
  onSealAndExport?: () => void;
  onRequestReview?: () => void;
  onOpenDossier?: () => void;
  onOpenCalculator?: () => void;
  onExportPdf?: () => void;
  onSaveSku?: () => void;
  onOpenRgi?: () => void;
}

const FOCUS_RING =
  'focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

function buildVerdictView(
  verdict: A2UIVerdictComponent,
  sealState: DossierSealState | undefined,
  isPreliminary: boolean,
) {
  const isSealed = sealState?.status === 'approved';
  const showPreliminary = isPreliminary && !isSealed;
  const statusTone = isSealed
    ? 'text-seal-ink'
    : showPreliminary
      ? 'text-amber-900 dark:text-amber-200'
      : 'text-[var(--color-success)]';
  const statusLabel = isSealed
    ? 'Clasificación sellada'
    : showPreliminary
      ? 'Orientación preliminar'
      : 'Clasificación sugerida';
  const rgiBadges = withStableKeys(
    Array.from(new Set(verdict.rgiApplied.map((r) => r.trim()).filter(Boolean))).slice(0, 2),
    (r) => r,
  );
  return {
    showPreliminary,
    statusTone,
    statusLabel,
    rgiBadges,
    summaryPoints: verdict.executiveSummary ?? [],
    isLongDesc: verdict.description.length > 210,
  };
}

function VerdictMetricsGrid({ verdict }: { verdict: A2UIVerdictComponent }) {
  return (
    <div className="mt-3.5 grid grid-cols-3 divide-x divide-border-hairline rounded-lg border border-border-hairline bg-surface-muted/50">
      <div className="px-3 py-2">
        <div className="text-[11px] text-ink-muted">Ad Valorem</div>
        <div className="mt-0.5 font-mono text-sm font-semibold text-ink-primary tabular-nums">{verdict.adValoremPercent}%</div>
      </div>
      <div className="px-3 py-2">
        <div className="text-[11px] text-ink-muted">IVA</div>
        <div className="mt-0.5 font-mono text-sm font-semibold text-ink-primary tabular-nums">{verdict.vatPercent}%</div>
      </div>
      <div className="min-w-0 px-3 py-2">
        <div className="text-[11px] text-ink-muted">Régimen</div>
        <div className="mt-0.5 truncate font-mono text-sm font-semibold text-ink-primary tabular-nums" title={verdict.legalRegimeSummary}>
          {verdict.legalRegimeCode}
        </div>
      </div>
    </div>
  );
}

function focusActiveComposer() {
  const sel = 'textarea[aria-label="Consulta arancelaria o descripción de mercancía"]';
  (document.querySelector<HTMLTextAreaElement>(`[data-active-thread-slot="true"] ${sel}`) ?? document.querySelector<HTMLTextAreaElement>(sel))?.focus();
}

export function VerdictCard({
  verdict, sealState, canSeal, canvasOpen = false, isPreliminary = false, hasLegalNotice = false, clientRef,
  onChangeClientRef, onSealAndExport, onRequestReview, onOpenDossier, onOpenCalculator, onExportPdf, onSaveSku, onOpenRgi,
}: VerdictCardProps) {
  const [descExpanded, setDescExpanded] = useState(false);
  const vm = buildVerdictView(verdict, sealState, isPreliminary);
  const metaItems = withStableKeys(
    [...vm.rgiBadges.map((b) => b.item), ...(verdict.statisticalUnit ? [`UF: ${verdict.statisticalUnit}`] : [])],
    (item) => item,
  );

  return (
    <section className="@container tos-fade rounded-card border border-border-subtle border-t-2 border-t-accent-brand bg-surface-panel p-3.5 shadow-[var(--shadow-workspace-card)] sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`font-semibold ${vm.statusTone}`}>{vm.statusLabel}</span>
          <ConfidenceBadge label={verdict.confidenceLabel} />
          {metaItems.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-ink-muted">
              {metaItems.map(({ item, key }, idx) => (
                <span key={key} className="inline-flex items-center gap-1.5">
                  {idx > 0 ? <span aria-hidden="true" className="text-ink-subtle">·</span> : null}
                  <span>{item}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-2.5 min-w-0">
        <CopyHsButton
          hsCode={verdict.hsCode}
          size="lg"
          className={`border-0 bg-transparent px-0 py-0 text-[clamp(1.35rem,5.5cqw,1.875rem)] font-semibold tracking-tight hover:bg-transparent ${FOCUS_RING}`}
        />
      </div>

      <div className="mt-1.5">
        <p className={`text-sm leading-relaxed text-ink-secondary ${vm.isLongDesc && !descExpanded ? 'line-clamp-3' : ''}`}>
          {verdict.description}
        </p>
        {vm.isLongDesc ? (
          <button type="button" onClick={() => setDescExpanded((p) => !p)} className={`mt-1 cursor-pointer rounded text-[11px] font-medium text-accent-ink hover:underline ${FOCUS_RING}`}>
            {descExpanded ? 'Mostrar menos' : 'Ver designación completa'}
          </button>
        ) : null}
      </div>

      <VerdictMetricsGrid verdict={verdict} />

      {verdict.legalRegimeSummary && !hasLegalNotice ? (
        <p className="mt-3 border-t border-border-hairline pt-2.5 text-xs leading-relaxed text-ink-secondary">
          {verdict.legalRegimeSummary}
        </p>
      ) : null}

      <VerdictExecutiveSummary hsCode={verdict.hsCode} points={vm.summaryPoints} />

      <div className="mt-4 border-t border-border-hairline pt-3">
        {vm.showPreliminary ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
            <span>Confirma los datos pendientes en el chat para cerrar el dictamen.</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={focusActiveComposer}
                className={`tos-tactile inline-flex cursor-pointer items-center rounded-full bg-accent-brand px-3 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-btn-lit)] hover:bg-accent-brand-hover hover:shadow-[var(--shadow-btn-lit-hover)] ${FOCUS_RING}`}
              >
                Responder en chat
              </button>
              {onOpenDossier ? (
                <button type="button" onClick={onOpenDossier} className={`tos-tactile inline-flex cursor-pointer items-center rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}>
                  Ver borrador
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <SealProposalBar
            hsCode={verdict.hsCode}
            sealState={sealState}
            canSeal={canSeal ?? true}
            canvasOpen={canvasOpen}
            clientRef={clientRef}
            onChangeClientRef={onChangeClientRef}
            onSealAndExport={onSealAndExport}
            onRequestReview={onRequestReview}
            onOpenCalculator={onOpenCalculator}
            onOpenDossier={onOpenDossier}
            onSaveSku={onSaveSku}
            onOpenRgi={onOpenRgi}
            onExportPdf={onExportPdf}
          />
        )}
      </div>
    </section>
  );
}
