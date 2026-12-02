'use client';

import { m, useReducedMotion } from 'framer-motion';
import { Calculator, FileSpreadsheet, FileText } from 'lucide-react';
import type { PendingCanvasArtifact } from '@/lib/workspace/canvas-streaming';

const RGI_STAGES = ['Mercancía', 'Arancel VE', 'RGI 1→6', 'Permisos OGA'] as const;

function resolveDossierStageIndex(phaseLabel: string): number {
  const lower = phaseLabel.toLowerCase();
  if (/permis|oga|régimen|restric|exoner/.test(lower)) return 3;
  if (/rgi|clasific|subpart|dictamen/.test(lower)) return 2;
  if (/arancel|partid|nota|búsqued|busc/.test(lower)) return 1;
  return 0;
}

function SkeletonLine({ widthClass }: { widthClass: string }) {
  return <div className={`h-2.5 animate-pulse rounded-full bg-surface-muted motion-reduce:animate-none ${widthClass}`} />;
}

/** Progressive live Canvas skeleton shown while Eve or Inngest streams an artifact. */
export function CanvasStreamingSkeleton({ pending }: { pending: PendingCanvasArtifact }) {
  const reduceMotion = useReducedMotion();
  const Icon =
    pending.kind === 'calculator' ? Calculator : pending.kind === 'batch_manifest' ? FileSpreadsheet : FileText;
  const stageIdx = resolveDossierStageIndex(pending.phaseLabel);
  const clampedPct = typeof pending.progressPct === 'number' ? Math.max(4, Math.min(100, Math.round(pending.progressPct))) : null;

  return (
    <m.div
      role="status"
      aria-busy="true"
      aria-live="polite"
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-3xl space-y-5 p-5"
    >
      <div className="tos-comet-border rounded-surface border border-accent-border bg-surface-panel p-5 shadow-elev-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent-border bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent-ink">
            <span className="h-2 w-2 rounded-full bg-accent-brand tos-live-dot" aria-hidden="true" />
            <span>Generando en vivo</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <Icon className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
            {pending.kindLabel}
          </span>
        </div>

        <h2 className="mt-3 text-base font-semibold tracking-tight text-ink-primary">{pending.phaseLabel}</h2>
        {pending.subject ? (
          <p className="mt-1 truncate text-xs text-ink-secondary">{pending.subject}</p>
        ) : null}

        {clampedPct !== null ? (
          <div className="mt-3 flex items-center gap-3">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedPct}
              aria-label="Progreso de generación"
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted"
            >
              <div
                className="h-full rounded-full bg-accent-brand transition-[width] duration-300"
                style={{ width: `${clampedPct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-semibold text-accent-ink tabular-nums">{clampedPct}%</span>
          </div>
        ) : null}
      </div>

      {pending.kind === 'dossier' ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {RGI_STAGES.map((label, idx) => {
              const active = idx === stageIdx;
              const passed = idx < stageIdx;
              return (
                <div
                  key={label}
                  className={`rounded-card border px-3 py-2.5 text-xs transition-colors ${
                    active
                      ? 'border-accent-border bg-accent-soft/70 font-semibold text-accent-ink'
                      : passed
                        ? 'border-border-subtle bg-surface-panel text-ink-primary'
                        : 'border-border-hairline bg-surface-muted/40 text-ink-muted'
                  }`}
                >
                  <div className="font-mono text-[10px] text-ink-subtle tabular-nums">0{idx + 1}</div>
                  <div className="mt-0.5 truncate">{label}</div>
                </div>
              );
            })}
          </div>

          <div className="rounded-card border border-border-subtle bg-surface-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-surface-muted px-3 py-1 font-mono text-sm font-semibold tracking-wider text-ink-muted tabular-nums">
                ••••.••.••.••
              </span>
              <div className="h-6 w-24 animate-pulse rounded-full bg-surface-muted motion-reduce:animate-none" />
            </div>
            <SkeletonLine widthClass="w-3/4" />
            <SkeletonLine widthClass="w-1/2" />
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <div className="space-y-2 rounded-field border border-border-hairline p-3">
                <SkeletonLine widthClass="w-24" />
                <SkeletonLine widthClass="w-full" />
                <SkeletonLine widthClass="w-5/6" />
              </div>
              <div className="space-y-2 rounded-field border border-border-hairline p-3">
                <SkeletonLine widthClass="w-28" />
                <SkeletonLine widthClass="w-4/5" />
                <SkeletonLine widthClass="w-2/3" />
              </div>
            </div>
          </div>
        </>
      ) : null}

      {pending.kind === 'calculator' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['Valor CIF', 'Total tributos', 'Tasa BCV'] as const).map((kpi) => (
              <div key={kpi} className="rounded-card border border-border-subtle bg-surface-panel p-4 space-y-2">
                <span className="text-[11px] font-medium text-ink-muted">{kpi}</span>
                <SkeletonLine widthClass="w-24" />
              </div>
            ))}
          </div>
          <div className="rounded-card border border-border-subtle bg-surface-panel p-4 space-y-3">
            {([
              { id: 'calc-row-1', width: 'w-2/3' },
              { id: 'calc-row-2', width: 'w-1/2' },
              { id: 'calc-row-3', width: 'w-3/5' },
            ] as const).map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-4 border-b border-border-hairline pb-2.5 last:border-none last:pb-0">
                <SkeletonLine widthClass={row.width} />
                <div className="h-3 w-16 animate-pulse rounded-full bg-surface-muted motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {pending.kind === 'batch_manifest' ? (
        <div className="rounded-card border border-border-subtle bg-surface-panel p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {['w-24', 'w-28', 'w-20'].map((w, i) => (
              <div key={i} className={`h-6 ${w} animate-pulse rounded-full bg-surface-muted motion-reduce:animate-none`} />
            ))}
          </div>
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center justify-between gap-3 rounded-field border border-border-hairline px-3 py-2.5">
              <SkeletonLine widthClass="w-16" />
              <SkeletonLine widthClass="w-1/2" />
              <SkeletonLine widthClass="w-20" />
            </div>
          ))}
        </div>
      ) : null}
    </m.div>
  );
}
