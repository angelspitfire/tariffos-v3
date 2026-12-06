import { FileDown, ShieldCheck } from 'lucide-react';
import type { LandingEditionConfig } from '@/lib/funnel/country-landings';

export interface LandingDemoNormativeFooterProps {
  config: LandingEditionConfig;
}

export function LandingDemoNormativeFooter({ config }: LandingDemoNormativeFooterProps) {
  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pt-2">
        <div className="space-y-2 max-w-2xl">
          <h2
            id="normative-scope-heading"
            className="font-display text-2xl sm:text-4xl font-semibold text-ink-primary [text-wrap:balance]"
          >
            {config.demoHeading}
          </h2>
          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
            {config.demoSubheading}
          </p>
        </div>

        <div className="shrink-0">
          <a
            href="/samples/dictamen-ejemplo-tariffos.pdf"
            download="Dictamen-Haforis-EXP-2026-0842.pdf"
            className="haforis-surface-lit inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full border border-border-strong hover:bg-surface-hover text-sm font-medium text-ink-primary whitespace-nowrap transition-colors"
          >
            <FileDown className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
            <span>Descargar Dictamen PDF de ejemplo</span>
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border-hairline text-xs text-ink-secondary">
        <div className="inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-ink-primary">Copiloto pericial con huella SHA-256:</strong>{' '}
            {config.slug === 've'
              ? 'diseñado para que el Agente de Aduanas revise, valide y suscriba cada dictamen bajo su Registro SENIAT.'
              : 'diseñado para que el Agente de Aduanas revise, valide y suscriba cada dictamen con su credencial.'}
          </span>
        </div>
        <span className="font-mono text-[11px] text-ink-muted">
          {config.slug === 've'
            ? 'Validado junto a clasificadores en La Guaira, Maiquetía y Puerto Cabello'
            : `Vigente · ${config.normativeBadge}`}
        </span>
      </div>
    </>
  );
}
