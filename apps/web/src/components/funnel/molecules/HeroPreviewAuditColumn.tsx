'use client';

import { CheckCircle2, FileCheck2, ShieldCheck } from 'lucide-react';
import { m } from 'framer-motion';
import type { HeroSampleCase } from '@/lib/funnel/hero-samples';

export interface HeroPreviewAuditColumnProps {
  activeCase: HeroSampleCase;
  prefersReducedMotion: boolean | null;
}

/** Right-hand tax breakdown bars and audit checklist inside the landing hero live preview. */
export function HeroPreviewAuditColumn({
  activeCase,
  prefersReducedMotion,
}: HeroPreviewAuditColumnProps) {
  return (
    <div className="lg:col-span-5 pt-5 lg:pt-0 lg:pl-6 flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-secondary">Carga tributaria</span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Arancel vigente
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 items-end pt-1">
          {activeCase.taxes.map((tax) => (
            <div key={tax.label} className="flex flex-col items-center justify-end gap-1.5">
              <span className="font-mono text-sm font-semibold text-ink-primary tabular-nums">
                {tax.value}
              </span>
              <div className="w-full max-w-[36px] h-20 rounded-full bg-surface-muted p-1 flex items-end">
                <m.div
                  initial={prefersReducedMotion ? false : { scaleY: 0.2 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  style={{ height: `${tax.pct}%` }}
                  className="w-full rounded-full origin-bottom bg-accent-brand"
                />
              </div>
              <span className="text-[11px] font-medium text-ink-muted text-center leading-tight">
                {tax.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 pt-4 border-t border-border-hairline text-xs">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <div className="font-semibold text-ink-primary">Validación pericial completada</div>
            <p className="text-ink-muted mt-0.5">{activeCase.hitlNote}</p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <FileCheck2 className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <div className="font-semibold text-ink-primary">Dictamen técnico PDF auditable</div>
            <p className="text-ink-muted mt-0.5">
              Listo para suscribir con Registro SENIAT, RIF y firma del Agente de Aduanas.
            </p>
            <a
              href="/samples/dictamen-ejemplo-tariffos.pdf"
              download="Dictamen-Haforis-EXP-2026-0842.pdf"
              className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-accent-ink hover:underline underline-offset-4"
            >
              Ver Dictamen PDF de ejemplo
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
