'use client';

import { m, useReducedMotion } from 'framer-motion';
import { FileCheck2, FileText, Pause, Play, Scale, ShieldCheck, Sparkles, Table2 } from 'lucide-react';
import { ScrollRevealStatement } from '../atoms/ScrollRevealStatement';
import { useCometPathLoop } from '../hooks/use-comet-path-loop';
import { LandingNeuralGraphSvg } from '../molecules/LandingNeuralGraphSvg';
import { NEURAL_STAGES } from '../molecules/landing-loop-data';

const WORKFLOW_PANELS = [
  {
    step: '01',
    title: 'Describe o adjunta el expediente',
    detail:
      'Escribe la mercancía o sube factura comercial, packing list, ficha técnica, foto o lote Excel/CSV.',
    items: ['Factura comercial', 'Packing list', 'Ficha técnica', 'Fotografía', 'Excel / CSV'],
  },
  {
    step: '02',
    title: 'Valida criterios merceológicos',
    detail:
      'Confirma composición, uso o especificaciones clave en la ficha pericial asistida con trazabilidad RGI 1 a 6.',
    items: ['Validación pericial', 'RGI 1 a 6', 'Notas Legales', 'Decreto vigente', 'Regímenes legales'],
  },
  {
    step: '03',
    title: 'Emite dictamen y guarda en tu catálogo',
    detail:
      'Exporta el dictamen técnico PDF firmado, revisa impuestos y reutiliza el precedente en tu catálogo SKU.',
    items: ['Dictamen PDF firmado', 'Cálculo CIF e impuestos', 'Registro SENIAT y firma', 'Catálogo SKU', 'Sábana Pre-SIDUNEA'],
  },
] as const;

export function LandingWorkflowSection() {
  const prefersReducedMotion = useReducedMotion();
  const {
    containerRef,
    pathRef,
    trailRef,
    glowRef,
    dotRef,
    isPaused,
    setIsPaused,
    activeStageIndex,
    jumpToStage,
  } = useCometPathLoop(NEURAL_STAGES, 0.075, 0);

  return (
    <section
      id="como-funciona"
      className="py-[var(--section-gap-s)] bg-surface-app haforis-band-lit border-t border-border-hairline"
    >
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 space-y-12">
        <div className="flex flex-col items-center space-y-6">
          <div aria-hidden="true" className="flex items-center justify-center gap-3 sm:gap-5">
            {[
              { Icon: FileText, offset: 'translate-y-2' },
              { Icon: Sparkles, offset: 'translate-y-0.5' },
              { Icon: Scale, offset: '-translate-y-1' },
              { Icon: ShieldCheck, offset: '-translate-y-1' },
              { Icon: Table2, offset: 'translate-y-0.5' },
              { Icon: FileCheck2, offset: 'translate-y-2' },
            ].map(({ Icon, offset }, idx) => (
              <m.span
                key={idx}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.9 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.45, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                className={`haforis-surface-lit w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-border-subtle flex items-center justify-center text-accent-ink ${offset}`}
              >
                <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </m.span>
            ))}
          </div>

          <div className="text-center max-w-3xl mx-auto space-y-3">
            <h2 className="haforis-section-title text-ink-primary [text-wrap:balance] mx-auto">
              De la factura al dictamen firmado en 3 pasos
            </h2>
            <ScrollRevealStatement
              text="Un solo espacio de trabajo conectado a toda tu operación aduanera"
              className="text-base sm:text-lg text-ink-primary leading-relaxed"
            />
          </div>
        </div>

        <div
          ref={containerRef}
          className="haforis-surface-lit rounded-lg border border-border-subtle px-4 py-6 sm:px-8 sm:py-7"
        >
          <LandingNeuralGraphSvg
            pathRef={pathRef}
            trailRef={trailRef}
            glowRef={glowRef}
            dotRef={dotRef}
            activeStageIndex={activeStageIndex}
            onJumpToStage={jumpToStage}
          />
          <div className="flex justify-center mt-2">
            <button
              type="button"
              onClick={() => setIsPaused((prev) => !prev)}
              aria-label={isPaused ? 'Reanudar grafo RGI' : 'Pausar grafo RGI'}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-full text-xs font-normal text-ink-secondary hover:text-ink-primary border border-border-subtle bg-surface-panel hover:bg-surface-hover transition-colors whitespace-nowrap cursor-pointer"
            >
              {isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reanudar</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pausar</span>
                </>
              )}
            </button>
          </div>
        </div>

        <ol className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {WORKFLOW_PANELS.map((panel) => (
            <li
              key={panel.step}
              className="border-t border-border-strong pt-6 space-y-4 min-w-0"
            >
              <div className="space-y-2">
                <span className="block font-mono text-2xl font-bold text-accent-ink tabular-nums">
                  {panel.step}
                </span>
                <h3 className="haforis-card-title text-ink-primary">
                  {panel.title}
                </h3>
              </div>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                {panel.detail}
              </p>
              <ul className="flex flex-wrap gap-1.5 pt-1">
                {panel.items.map((item) => (
                  <li
                    key={item}
                    className="px-3 py-1 rounded-full text-xs bg-surface-muted border border-border-hairline text-ink-secondary"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
